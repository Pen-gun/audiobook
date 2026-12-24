"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { bookQueryOptions } from "@/features/books/api/use-book";
import { useRequireListener } from "@/features/auth/hooks/use-gate";
import { ApiError } from "@/lib/api-error";
import type { BookDetail, ProgressRow } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { cancelPendingSeek, clearUnavailable, saveProgressNow } from "../hooks/use-progress-sync";
import { beginPlayRequest, endPlayRequest, isCurrentPlayRequest, mayOpenGate, usePlayRequest } from "../play-request";
import { usePlayer } from "../store";

type Start = { chapterId: string; positionSec: number };

const UNAVAILABLE = "This book is no longer available.";

/** Reports a failed fetch. 401 is the gate's business, so it stays silent. */
function reportError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return;
    toast.error(error.status === 404 ? UNAVAILABLE : error.message);
    return;
  }
  toast.error("Something went wrong. Try again.");
}

/**
 * The single entry point for starting playback (P1, P3 and P4 use it). Any number of components may use it:
 * the pending press is shared, and the latest press wins.
 */
export function usePlayBook(): {
  /**
   * `start` is an explicit place (a chapter row, a bookmark): it seeks even in the loaded book. With
   * `{ resume: true }` it is only where the listener left off: a book that is already loaded keeps playing
   * from where it is.
   */
  playBook(target: BookDetail | { slug: string }, start?: Start, options?: { resume?: boolean }): Promise<void>;
  /** A press somewhere in the tab is waiting for its book. */
  pending: boolean;
  /** The slug of that book, so only its tile shows loading: `pendingSlug === book.slug`. */
  pendingSlug: string | null;
} {
  const queryClient = useQueryClient();
  const requireListener = useRequireListener();
  const pendingSlug = usePlayRequest((s) => s.slug);

  const playBook = useCallback(
    async (target: BookDetail | { slug: string }, start?: Start, options?: { resume?: boolean }): Promise<void> => {
      const request = beginPlayRequest(target.slug);
      try {
        if (!(await requireListener("play", { isCancelled: () => !mayOpenGate(request) }))) return;
        if (!isCurrentPlayRequest(request)) return;

        let book: BookDetail;
        let resume: { chapterId?: string; positionSec?: number } = start ?? {};
        try {
          book =
            "chapters" in target
              ? target
              : await queryClient.fetchQuery({ ...bookQueryOptions(target.slug), staleTime: 0 });

          if (!isCurrentPlayRequest(request)) return;
          const player = usePlayer.getState();
          // A resume place never moves a book that is already playing; an explicit start does.
          const seekTo = options?.resume ? undefined : start;
          // A start in a chapter the loaded snapshot does not know (the book changed since) needs a reload.
          const known = !seekTo || player.book?.chapters.some((c) => c.id === seekTo.chapterId);
          if (player.book?.id === book.id && known) {
            // Same book: no reload. In the loaded chapter a start is only a seek.
            if (seekTo) {
              const index = player.book.chapters.findIndex((c) => c.id === seekTo.chapterId);
              if (index === player.chapterIndex) player.seek(seekTo.positionSec);
              else if (index >= 0) player.goToChapter(index, seekTo.positionSec);
              // A start at the very end of a finished book moves nothing, and Play on "ended" would restart
              // the book. From "paused" the engine ends the chapter again and the saved place stays.
              if (index >= 0 && usePlayer.getState().status === "ended") usePlayer.getState().setStatus("paused");
            }
            if (seekTo || player.status !== "playing") usePlayer.getState().play();
            return;
          }

          if (!start) {
            // A failed progress fetch must not block playback: start from the beginning.
            const progress = await queryClient
              .fetchQuery<{ progress: ProgressRow | null }>({
                queryKey: qk.progress.book(book.id),
                queryFn: () =>
                  unwrap<{ progress: ProgressRow | null }>(
                    client.api.progress[":bookId"].$get({ param: { bookId: book.id } }),
                  ),
                staleTime: 0,
                retry: false,
              })
              .then((res) => res.progress)
              .catch(() => null);
            if (!isCurrentPlayRequest(request)) return;
            // Completed or empty progress starts the book from the beginning.
            resume = progress && !progress.completedAt ? progress : {};
          }
        } catch (error) {
          // A superseded press is no longer the user's business.
          if (isCurrentPlayRequest(request)) reportError(error);
          return;
        }

        // The user asked for this book explicitly: retry syncing it, and keep the old book's position.
        clearUnavailable(book.id);
        if (usePlayer.getState().book) {
          saveProgressNow("chapter");
          cancelPendingSeek();
        }
        // A chapter that is no longer in the book means a stale position: start from the beginning.
        if (resume.chapterId && !book.chapters.some((c) => c.id === resume.chapterId)) resume = {};
        usePlayer.getState().load(book, resume);
        usePlayer.getState().play();
      } finally {
        endPlayRequest(request);
      }
    },
    [queryClient, requireListener],
  );

  return { playBook, pending: pendingSlug !== null, pendingSlug };
}
