"use client";

import type { PermissionKey, RoleBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { applyChanges, type Changes } from "@/features/admin/changes";
import { hasCode, trackUser } from "@/features/admin/mutation-helpers";
import { ApiError } from "@/lib/api-error";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { invalidateRoleUses, roleWriteFailed, roleWriteKey, writeRole } from "./role-cache";

export type RoleEdit = { name?: string; changes?: Changes };

/**
 * Saves what was changed on a role: its name, its permissions or both. The API replaces the whole permission
 * list, so the role is read again right before the write and the changes are made to that: a permission another
 * admin removed meanwhile stays removed. Another write landing between that read and this one is still
 * overwritten; only the API could close that gap. `ROLE_EXISTS` is not toasted: the form shows it.
 */
export function useUpdateRole(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: roleWriteKey(id),
    meta: { toast: false },
    mutationFn: async ({ name, changes }: RoleEdit) => {
      const body: Partial<RoleBody> = {};
      if (name !== undefined) body.name = name;
      if (changes) {
        const latest = (await unwrap(client.api.admin.roles.$get())).roles.find((r) => r.id === id);
        if (!latest) throw new ApiError("Role not found", 404, "ROLE_NOT_FOUND"); // as the PATCH would answer
        body.permissionKeys = applyChanges(latest.permissionKeys, changes).sort() as PermissionKey[];
      }
      return (await unwrap(client.api.admin.roles[":id"].$patch({ param: { id }, json: body }))).role;
    },
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (role, _edit, { sameUser }) => {
      if (!sameUser()) return;
      await writeRole(qc, role);
      invalidateRoleUses(qc);
      toast("Role saved.");
    },
    onError: (error, _edit, ctx) => {
      if (ctx?.sameUser() && !hasCode(error, "ROLE_EXISTS")) roleWriteFailed(qc, error);
    },
  });
}
