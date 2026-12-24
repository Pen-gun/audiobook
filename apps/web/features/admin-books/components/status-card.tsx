"use client";

import type { AdminBook, BookStatus } from "@audiobook/shared";
import { useId, useRef } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/book/status-badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api-error";
import type { BookAbilities } from "../abilities";
import { StatusChangedError } from "../api/check-status";
import { useSetStatus } from "../api/use-set-status";
import { statusActions, type StatusAction } from "../status-actions";
import { EditorCard } from "./editor-card";

const EXPLANATIONS: Record<BookStatus, string> = {
  DRAFT: "Only admins can see this book.",
  PENDING: "Waiting for a publisher to review it.",
  PUBLISHED: "Listeners can find and play this book.",
  ARCHIVED: "Hidden from listeners. Their progress and library entries stay but show as unavailable.",
};

const DONE: Record<StatusAction["key"], string> = {
  publish: "Book published.",
  unpublish: "Book unpublished.",
  submit: "Submitted for review.",
  toDraft: "Moved back to draft.",
  restore: "Book restored to draft.",
};

export function StatusCard({ book, abilities }: { book: AdminBook; abilities: BookAbilities }) {
  const setStatus = useSetStatus(book);
  const hintId = useId();
  const state = useRef<HTMLDivElement>(null);
  const actions = statusActions(book, abilities);
  const hint = actions.find((a) => a.disabledReason)?.disabledReason;

  async function run(action: StatusAction) {
    try {
      await setStatus.mutateAsync(action.target);
    } catch (err) {
      const noChapters = err instanceof ApiError && err.code === "NO_CHAPTERS";
      toast.error(
        noChapters
          ? "Add at least one chapter before publishing."
          : err instanceof Error && err.message
            ? err.message
            : "Something went wrong. Try again.",
      );
      if (err instanceof StatusChangedError) state.current?.focus(); // other actions took the button's place
      return;
    }
    toast(DONE[action.key]);
    state.current?.focus(); // the pressed button is replaced by the new status's actions
  }

  return (
    <EditorCard title="Status">
      <div ref={state} tabIndex={-1} className="flex flex-col items-start gap-2 rounded-sm">
        <StatusBadge status={book.status} />
        <p className="text-small text-muted-foreground">{EXPLANATIONS[book.status]}</p>
      </div>
      {actions.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((action, i) => (
            <Button
              key={action.key}
              type="button"
              variant={i === 0 && action.key !== "unpublish" ? "primary" : "secondary"}
              loading={setStatus.isPending && setStatus.variables === action.target}
              disabled={setStatus.isPending || action.disabledReason !== undefined}
              aria-describedby={action.disabledReason ? hintId : undefined}
              onClick={() => void run(action)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-caption mt-2 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </EditorCard>
  );
}
