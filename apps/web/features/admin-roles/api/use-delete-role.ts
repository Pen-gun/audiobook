"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isRefusal, trackUser } from "@/features/admin/mutation-helpers";
import type { AdminRole } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";
import { invalidateRoleUses, roleWriteFailed } from "./role-cache";

/**
 * Deletes a role. `onDeleted` runs before the role leaves the list, so the page can let go of it first.
 * A refusal is toasted; other failures are left to the confirm dialog.
 */
export function useDeleteRole(id: string, onDeleted: () => void) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: () => unwrapVoid(client.api.admin.roles[":id"].$delete({ param: { id } })),
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (_data, _vars, { sameUser }) => {
      if (!sameUser()) return;
      await qc.cancelQueries({ queryKey: qk.admin.roles });
      onDeleted();
      qc.setQueryData<AdminRole[]>(qk.admin.roles, (old) => old?.filter((r) => r.id !== id));
      void qc.invalidateQueries({ queryKey: qk.admin.roles });
      invalidateRoleUses(qc);
      toast("Role deleted.");
    },
    onError: (error, _vars, ctx) => {
      if (ctx?.sameUser() && isRefusal(error)) roleWriteFailed(qc, error);
    },
  });
}
