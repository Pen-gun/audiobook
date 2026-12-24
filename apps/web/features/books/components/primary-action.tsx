"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, Pause, Play } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { usePlayBook } from "@/features/player/api/use-play-book";
import { usePlayer } from "@/features/player/store";
import { bookProgressOptions, useBookProgress } from "@/features/progress/api/use-book-progress";
import type { BookDetail } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { primaryActionState } from "../primary-action";

/**
 * The one big button: Start listening, Resume, Listen again, Pause, Resume, or a disabled reason. One real
 * `<button>` with a play visual inside it (never a nested button).
 */
export function PrimaryAction({ book }: { book: BookDetail }) {
  const queryClient = useQueryClient();
  const me = useMe();
  const signedIn = !!me.data;
  const progressQuery = useBookProgress(book.id, signedIn);
  const { playBook, pendingSlug } = usePlayBook();
  const playerBookId = usePlayer((s) => s.book?.id ?? null);
  const status = usePlayer((s) => s.status);
  const autoplay = usePlayer((s) => s.autoplay);
  const captionId = useId();

  const progress = progressQuery.data?.progress ?? null;
  const action = primaryActionState({ book, progress, player: { bookId: playerBookId, status, autoplay } });
  // While a signed-in listener's progress loads the button shows "Start listening", faded, and a press waits.
  const waiting = signedIn && progressQuery.isPending && action.kind === "start";
  const loading = pendingSlug === book.slug;
  const disabled = action.kind === "premium" || action.kind === "noAudio";

  async function press() {
    if (disabled) return;
    let known = progress;
    if (waiting) {
      // The same request the query is already running; a failed one behaves as no progress.
      known = await queryClient
        .fetchQuery(bookProgressOptions(book.id))
        .then((res) => res.progress)
        .catch(() => null);
    }
    const state = usePlayer.getState();
    const now = primaryActionState({
      book,
      progress: known,
      player: { bookId: state.book?.id ?? null, status: state.status, autoplay: state.autoplay },
    });
    switch (now.kind) {
      case "pause":
        state.pause();
        return;
      case "continue":
        state.play();
        return;
      case "again":
        // "Listen again" starts chapter 1 at 0, even when the finished book is still loaded.
        await playBook(book, { chapterId: book.chapters[0]!.id, positionSec: 0 });
        return;
      case "start":
      case "resume":
        // The player resumes from the saved progress by itself.
        await playBook(book);
        return;
    }
  }

  const Icon = disabled ? Lock : action.kind === "pause" ? Pause : Play;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Button
        type="button"
        size="lg"
        disabled={disabled}
        aria-busy={waiting || loading || undefined}
        aria-describedby={action.kind === "premium" ? captionId : undefined}
        className={cn("h-auto min-h-12 w-full justify-start gap-3 py-2 pl-2 text-left whitespace-normal md:w-auto", waiting && "opacity-60")}
        onClick={() => void press()}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-foreground/20">
          {loading ? (
            <Loader2 aria-hidden data-slot="spinner" className="size-4 motion-safe:animate-spin" />
          ) : (
            <Icon aria-hidden className="size-4" fill={disabled ? "none" : "currentColor"} />
          )}
        </span>
        {action.label}
      </Button>
      {action.kind === "premium" ? (
        <p id={captionId} className="text-small text-muted-foreground">
          This book isn&apos;t available to stream yet.
        </p>
      ) : null}
    </div>
  );
}
