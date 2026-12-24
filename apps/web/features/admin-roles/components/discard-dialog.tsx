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

/** Asks before unsaved role changes are dropped. Esc and a click outside keep them. */
export function DiscardDialog({
  open,
  name,
  onDiscard,
  onKeep,
}: {
  open: boolean;
  name: string;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onKeep())}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Discard changes to {name}?</DialogTitle>
          <DialogDescription className="sr-only">Your unsaved changes will be lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onKeep}>
            Keep editing
          </Button>
          <Button variant="destructive" onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
