"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { closeOnRefusal, hasCode } from "@/features/admin/mutation-helpers";
import type { AdminRole } from "@/lib/api-types";
import { formatCount } from "@/lib/format";
import { useDeleteRole } from "../api/use-delete-role";

export function DeleteRoleDialog({
  role,
  open,
  onOpenChange,
  onGone,
}: {
  role: AdminRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The role no longer exists, deleted here or elsewhere. */
  onGone: () => void;
}) {
  const remove = useDeleteRole(role.id, onGone);
  const people = `${formatCount(role.userCount)} ${role.userCount === 1 ? "person" : "people"}`;

  async function onConfirm() {
    try {
      await remove.mutateAsync();
    } catch (error) {
      if (hasCode(error, "ROLE_NOT_FOUND")) onGone();
      closeOnRefusal(error);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete the ${role.name} role?`}
      body={
        role.userCount === 0
          ? "No one has this role."
          : `${people} will lose the permissions it gives. This can't be undone.`
      }
      confirmLabel="Delete role"
      destructive
      onConfirm={onConfirm}
    />
  );
}
