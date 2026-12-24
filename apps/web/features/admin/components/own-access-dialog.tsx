"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";

/** Asks before an admin saves a change that takes `role:manage` away from themselves. */
export function OwnAccessDialog({
  open,
  onOpenChange,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Remove your own access to roles?"
      body="You won't be able to manage roles any more, and you can't undo this yourself. Someone else who manages roles would have to give it back."
      confirmLabel={confirmLabel}
      destructive
      onConfirm={onConfirm}
    />
  );
}
