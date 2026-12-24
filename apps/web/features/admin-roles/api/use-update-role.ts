"use client";

import type { RoleBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, trackUser } from "@/features/admin/mutation-helpers";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { invalidateRoleUses, roleWriteFailed, writeRole } from "./role-cache";

/** Saves a role. Leave `name` out for a built-in role. `ROLE_EXISTS` is not toasted: the form shows it. */
export function useUpdateRole(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["admin", "roles", "write"],
    meta: { toast: false },
    mutationFn: async (body: Partial<RoleBody>) =>
      (await unwrap(client.api.admin.roles[":id"].$patch({ param: { id }, json: body }))).role,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (role, _body, { sameUser }) => {
      if (!sameUser()) return;
      await writeRole(qc, role);
      invalidateRoleUses(qc);
      toast("Role saved.");
    },
    onError: (error, _body, ctx) => {
      if (ctx?.sameUser() && !hasCode(error, "ROLE_EXISTS")) roleWriteFailed(qc, error);
    },
  });
}
