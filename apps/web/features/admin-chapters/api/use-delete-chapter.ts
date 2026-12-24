"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sameUser } from "@/features/admin-books/api/book-cache";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";
import { chapterScope, writeChapters } from "./chapter-cache";

/** The dialog shows a failure, so there is no toast for it. */
export function useDeleteChapter(bookId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    scope: chapterScope(bookId),
    mutationFn: (chapterId: string) =>
      unwrapVoid(client.api.admin.books[":id"].chapters[":chapterId"].$delete({ param: { id: bookId, chapterId } })),
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (_data, chapterId, { stillSameUser }) => {
      if (!stillSameUser()) return;
      await writeChapters(qc, bookId, (all) => all.filter((c) => c.id !== chapterId));
    },
    onError: () => void qc.invalidateQueries({ queryKey: qk.admin.books.detail(bookId) }),
  });
}
