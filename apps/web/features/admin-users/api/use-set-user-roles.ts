"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, toastError, trackUser } from "@/features/admin/mutation-helpers";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { applyUser } from "./use-admin-user";

/** Replaces a user's roles with exactly `roleIds` (empty removes them all). Needs `role:manage`. */
export function useSetUserRoles(id: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: async (roleIds: string[]) =>
      (await unwrap(client.api.admin.users[":id"].roles.$put({ param: { id }, json: { roleIds } }))).user,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (user, _roleIds, { sameUser }) => {
      if (!sameUser()) return;
      await applyUser(qc, user);
      void qc.invalidateQueries({ queryKey: qk.admin.roles }); // userCount
      // Your own roles decide what you may do. The key also covers qk.permissions.
      if (qc.getQueryData<Me | null>(qk.me)?.user.id === id) void qc.invalidateQueries({ queryKey: qk.me });
      toast("Roles updated.");
    },
    onError: (error, _roleIds, ctx) => {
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
