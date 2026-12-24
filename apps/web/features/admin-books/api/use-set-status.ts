"use client";

import type { AdminBook, BookStatus } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";
import { forgetPublicBook, invalidateBookLists, sameUser, storeBook } from "./book-cache";

/** Moves a book to another status, archiving included. The caller shows a failure, so there is no toast for it. */
export function useSetStatus(id: string) {
  const qc = useQueryClient();
  const queryKey = qk.admin.books.detail(id);
  return useMutation({
    meta: { toast: false },
    mutationFn: async (status: BookStatus) =>
      (await unwrap(client.api.admin.books[":id"].status.$post({ param: { id }, json: { status } }))).book,
    onMutate: () => ({ stillSameUser: sameUser(qc), before: qc.getQueryData<AdminBook>(queryKey)?.status }),
    onSuccess: async (book, status, { stillSameUser, before }) => {
      if (!stillSameUser()) return;
      await storeBook(qc, book);
      if (book.status !== "PUBLISHED") forgetPublicBook(qc, book.slug);
      // Listeners' shelves also show an archived book (as unavailable), so archiving always counts.
      invalidateBookLists(qc, { publicToo: [before, status].some((s) => s === "PUBLISHED" || s === "ARCHIVED") });
    },
    // A refusal usually means the book changed elsewhere (its last chapter, its status), so show it as it is now.
    onError: () => void qc.invalidateQueries({ queryKey }),
  });
}
