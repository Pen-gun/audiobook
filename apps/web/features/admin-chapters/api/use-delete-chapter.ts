"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshAfterError, sameUser } from "@/features/admin-books/api/book-cache";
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
    onError: (error) => refreshAfterError(qc, error, bookId),
  });
}
