"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sameUser } from "@/features/admin-books/api/book-cache";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { chapterScope, writeChapters } from "./chapter-cache";

/** The title editor shows a failure, so there is no toast for it. */
export function useRenameChapter(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    scope: chapterScope(bookId),
    mutationFn: async ({ chapterId, title }: { chapterId: string; title: string }) =>
      (
        await unwrap(
          client.api.admin.books[":id"].chapters[":chapterId"].$patch({
            param: { id: bookId, chapterId },
            json: { title },
          }),
        )
      ).chapter,
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (chapter, _vars, { stillSameUser }) => {
      if (!stillSameUser()) return;
      await writeChapters(qc, bookId, (all) => all.map((c) => (c.id === chapter.id ? { ...c, title: chapter.title } : c)));
    },
    onError: () => void qc.invalidateQueries({ queryKey: qk.admin.books.detail(bookId) }),
  });
}
