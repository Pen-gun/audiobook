"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * A confirmation on shadcn Dialog. `onConfirm` runs once per click (a second click while it is pending is
 * ignored). When it resolves the dialog closes through `onOpenChange(false)`. When it rejects the dialog
 * stays open and shows the error's message, ready for a retry. While pending the dialog cannot be dismissed.
 * `requireText` keeps Confirm disabled until the field matches it exactly.
 *
 * Focus: the element that had focus when the dialog opened gets it back when it closes. When that element is
 * gone (the row it sat in was deleted, or it was a menu item), `fallbackFocus` names the target instead.
 * Focus the caller has already moved somewhere else is left alone.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  destructive = false,
  requireText,
  onConfirm,
  fallbackFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  requireText?: string;
  onConfirm: () => Promise<void>;
  fallbackFocus?: () => HTMLElement | null;
}) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const fieldId = useId();
  const opener = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);

  // Before anything inside the dialog takes focus. A menu item is about to unmount: it is no opener.
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body && !active.closest("[role=menu]") ? active : null;
  }, [open]);

  function restoreFocus(event: Event) {
    const active = document.activeElement;
    // Someone moved focus on purpose (to a heading, say): leave it.
    if (active instanceof HTMLElement && active !== document.body && !content.current?.contains(active)) {
      event.preventDefault();
      return;
    }
    const target = opener.current?.isConnected ? opener.current : (fallbackFocus?.() ?? null);
    if (target) {
      event.preventDefault();
      target.focus();
    }
  }

  function handleOpenChange(next: boolean) {
    if (busy.current) return;
    if (!next) {
      setTyped("");
      setError(null);
    }
    onOpenChange(next);
  }

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Something went wrong. Try again.");
      return;
    } finally {
      busy.current = false;
      setPending(false);
    }
    handleOpenChange(false);
  }

  const blocked = requireText !== undefined && typed !== requireText;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent ref={content} className="wrap-anywhere" showCloseButton={false} onCloseAutoFocus={restoreFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div>{body}</div>
          </DialogDescription>
        </DialogHeader>
        {requireText !== undefined ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>
              Type <strong className="font-semibold whitespace-pre-wrap">{requireText}</strong> to confirm
            </Label>
            <Input
              id={fieldId}
              value={typed}
              autoComplete="off"
              readOnly={pending}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-small text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" disabled={pending} onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            loading={pending}
            disabled={blocked}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
