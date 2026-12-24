"use client";

import type { CreateChapterBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sameUser } from "@/features/admin-books/api/book-cache";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { chapterScope, writeChapters } from "./chapter-cache";

/** The panel shows a failure, so there is no toast for it. */
export function useAddChapter(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    scope: chapterScope(bookId),
    mutationFn: async (json: CreateChapterBody) =>
      (await unwrap(client.api.admin.books[":id"].chapters.$post({ param: { id: bookId }, json }))).chapter,
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (chapter, _vars, { stillSameUser }) => {
      if (!stillSameUser()) return;
      await writeChapters(qc, bookId, (all) => [...all.filter((c) => c.id !== chapter.id), chapter]);
    },
    // The chapter may have been added although the answer did not arrive.
    onError: () => void qc.invalidateQueries({ queryKey: qk.admin.books.detail(bookId) }),
  });
}
