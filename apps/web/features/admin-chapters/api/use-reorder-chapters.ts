"use client";

import type { AdminBook, AdminChapter } from "@audiobook/shared";
import { notifyManager, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { refreshAfterError, sameUser } from "@/features/admin-books/api/book-cache";
import { ApiError } from "@/lib/api-error";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { arrange, moveId } from "../move-id";
import { chapterScope, writeChapters } from "./chapter-cache";

/**
 * Optimistic reordering. The wanted order lies over the server's until it is saved, so a refetch or the answer to
 * an older save never shows through. Saves run one at a time and each sends the latest order, so moves made
 * meanwhile go out together and an old order can never be the last one saved. A failure drops every unsaved move.
 */
export function useReorderChapters(bookId: string, chapters: AdminChapter[]) {
  const qc = useQueryClient();
  const queryKey = qk.admin.books.detail(bookId);
  const [wanted, setWanted] = useState<string[] | null>(null);
  // The same as `wanted`, for a save that starts or ends between renders.
  const latest = useRef<string[] | null>(null);
  const sent = useRef<string[] | null>(null);

  const save = useMutation({
    meta: { toast: false },
    scope: chapterScope(bookId),
    mutationFn: async () => {
      const order = latest.current;
      const book = qc.getQueryData<AdminBook>(queryKey);
      // Already sent by the save before this one, or dropped with a failure.
      if (!order || order === sent.current || !book) return null;
      sent.current = order;
      const chapterIds = arrange(
        book.chapters.map((c) => c.id),
        order,
      );
      const saved = await unwrap(
        client.api.admin.books[":id"].chapters.order.$put({ param: { id: bookId }, json: { chapterIds } }),
      );
      return { order, chapters: saved.chapters };
    },
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (saved, _vars, { stillSameUser }) => {
      if (!saved || !stillSameUser()) return;
      await writeChapters(qc, bookId, () => saved.chapters);
      if (latest.current !== saved.order) return; // moved again meanwhile: the next save is queued
      latest.current = null;
      // After the cache has told its observers, so the old order does not show in between.
      notifyManager.schedule(() => setWanted((now) => (now === saved.order ? null : now)));
    },
    onError: (error, _vars, context) => {
      latest.current = null;
      setWanted(null);
      refreshAfterError(qc, error, bookId);
      if (context && !context.stillSameUser()) return;
      toast.error(
        error instanceof ApiError && error.code === "ORDER_MISMATCH"
          ? "The chapters changed in another tab. We've reloaded them."
          : "We couldn't save the new order.",
      );
    },
  });

  const ordered = useMemo(() => {
    if (!wanted) return chapters;
    const byId = new Map(chapters.map((c) => [c.id, c]));
    return arrange([...byId.keys()], wanted).map((id) => byId.get(id)!);
  }, [chapters, wanted]);

  /** False when the chapter is already there. */
  function move(id: string, toIndex: number): boolean {
    const ids = arrange(
      chapters.map((c) => c.id),
      latest.current ?? [],
    );
    const next = moveId(ids, id, toIndex);
    if (next === ids) return false;
    latest.current = next;
    setWanted(next);
    save.mutate();
    return true;
  }

  return { ordered, move, saving: wanted !== null };
}
