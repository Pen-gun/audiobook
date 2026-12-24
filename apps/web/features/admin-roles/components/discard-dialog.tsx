"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useReturnFocus } from "@/lib/use-return-focus";

/** Asks before unsaved role changes are dropped. Esc and a click outside keep them. */
export function DiscardDialog({
  open,
  name,
  saving,
  onDiscard,
  onKeep,
}: {
  open: boolean;
  name: string;
  /** A save of these changes is on its way: too late to discard them. The dialog closes when it is done. */
  saving: boolean;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onKeep())}>
      <DialogContent className="wrap-anywhere" showCloseButton={false} onCloseAutoFocus={returnFocus}>
        <DialogHeader>
          <DialogTitle>Discard changes to {name}?</DialogTitle>
          <DialogDescription className="sr-only">Your unsaved changes will be lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onKeep}>
            Keep editing
          </Button>
          <Button variant="destructive" disabled={saving} onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
