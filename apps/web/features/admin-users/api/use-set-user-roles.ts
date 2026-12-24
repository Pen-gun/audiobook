"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { applyChanges, type Changes } from "@/features/admin/changes";
import { hasCode, toastError, trackUser } from "@/features/admin/mutation-helpers";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { applyUser } from "./use-admin-user";

/**
 * Gives and takes away roles. The API only replaces the whole set, so the user is read again right before the
 * write and the changes are made to that: a role another admin removed meanwhile stays removed. Another write
 * landing between that read and this one is still overwritten; only the API could close that gap (with a version
 * check, or with endpoints that add and remove one role). Needs `role:manage` and `user:read`.
 */
export function useSetUserRoles(id: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: async (changes: Changes) => {
      const param = { id };
      const { user } = await unwrap(client.api.admin.users[":id"].$get({ param }));
      const roleIds = applyChanges(user.roles.map((r) => r.id), changes);
      return (await unwrap(client.api.admin.users[":id"].roles.$put({ param, json: { roleIds } }))).user;
    },
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (user, _changes, { sameUser }) => {
      if (!sameUser()) return;
      await applyUser(qc, user);
      void qc.invalidateQueries({ queryKey: qk.admin.roles }); // userCount
      // Your own roles decide what you may do. The key also covers qk.permissions.
      if (qc.getQueryData<Me | null>(qk.me)?.user.id === id) void qc.invalidateQueries({ queryKey: qk.me });
      toast("Roles updated.");
    },
    onError: (error, _changes, ctx) => {
      if (!ctx?.sameUser()) return;
      if (hasCode(error, "UNKNOWN_ROLE")) {
        toast.error("That role no longer exists. Reload and try again.");
        void qc.invalidateQueries({ queryKey: qk.admin.roles });
        void qc.invalidateQueries({ queryKey: qk.admin.users.detail(id) });
        return;
      }
      toastError(error);
      if (hasCode(error, "USER_NOT_FOUND")) void qc.invalidateQueries({ queryKey: qk.admin.users.detail(id) });
    },
  });
}
