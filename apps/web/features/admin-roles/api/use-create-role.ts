"use client";

import type { RoleBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, trackUser } from "@/features/admin/mutation-helpers";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { roleWriteFailed, roleWriteKey, writeRole } from "./role-cache";

/** Creates a role. `ROLE_EXISTS` is not toasted: the form shows it under the name. */
export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: roleWriteKey(null),
    meta: { toast: false },
    mutationFn: async (body: RoleBody) => (await unwrap(client.api.admin.roles.$post({ json: body }))).role,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (role, _body, { sameUser }) => {
      if (!sameUser()) return;
      await writeRole(qc, role);
      toast("Role created.");
    },
    onError: (error, _body, ctx) => {
      if (ctx?.sameUser() && !hasCode(error, "ROLE_EXISTS")) roleWriteFailed(qc, error);
    },
  });
}
