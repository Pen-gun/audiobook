"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useRequireListener } from "@/features/auth/hooks/use-gate";
import { ApiError } from "@/lib/api-error";
import type { BookDetail, ProgressRow } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { cancelPendingSeek, clearUnavailable, saveProgressNow } from "../hooks/use-progress-sync";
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

/** The single entry point for starting playback (P1, P3 and P4 use it). */
export function usePlayBook(): {
  playBook(target: BookDetail | { slug: string }, start?: Start): Promise<void>;
  pending: boolean;
} {
  const queryClient = useQueryClient();
  const requireListener = useRequireListener();
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  const playBook = useCallback(
    async (target: BookDetail | { slug: string }, start?: Start): Promise<void> => {
      if (inFlight.current) return;
      inFlight.current = true;
      setPending(true);
      try {
        if (!(await requireListener("play"))) return;

        let book: BookDetail;
        let resume: { chapterId?: string; positionSec?: number } = start ?? {};
        try {
          book =
            "chapters" in target
              ? target
              : await queryClient.fetchQuery<BookDetail>({
                  queryKey: qk.books.detail(target.slug),
                  // The API wraps the book: `data` is `{ book }`.
                  queryFn: () =>
                    unwrap<{ book: BookDetail }>(client.api.books[":slug"].$get({ param: { slug: target.slug } })).then(
                      (res) => res.book,
                    ),
                  staleTime: 0,
                });

          const player = usePlayer.getState();
          if (player.book?.id === book.id) {
            // Same book: seek instead of reloading.
            if (start) {
              const index = book.chapters.findIndex((c) => c.id === start.chapterId);
              if (index >= 0) player.goToChapter(index, start.positionSec);
            }
            if (start || player.status !== "playing") usePlayer.getState().play();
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
            // Completed or empty progress starts the book from the beginning.
            resume = progress && !progress.completedAt ? progress : {};
          }
        } catch (error) {
          reportError(error);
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
        inFlight.current = false;
        setPending(false);
      }
    },
    [queryClient, requireListener],
  );

  return { playBook, pending };
}
