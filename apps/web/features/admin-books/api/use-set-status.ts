"use client";

import type { AdminBook, BookStatus } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { forgetPublicBook, invalidateBookLists, refreshAfterError, sameUser, storeBook } from "./book-cache";
import { checkStatus } from "./check-status";

/**
 * Moves the book on screen to another status, archiving included, if it is still in the status shown (see
 * checkStatus). The caller shows a failure, so there is no toast for it.
 */
export function useSetStatus(shown: Pick<AdminBook, "id" | "status">) {
  const qc = useQueryClient();
  const { id } = shown;
  return useMutation({
    meta: { toast: false },
    mutationFn: async (status: BookStatus) => {
      await checkStatus(qc, shown);
      return (await unwrap(client.api.admin.books[":id"].status.$post({ param: { id }, json: { status } }))).book;
    },
    onMutate: () => ({ stillSameUser: sameUser(qc), before: shown.status }),
    onSuccess: async (book, status, { stillSameUser, before }) => {
      if (!stillSameUser()) return;
      await storeBook(qc, book);
      if (book.status !== "PUBLISHED") forgetPublicBook(qc, book.slug);
      // Listeners' shelves also show an archived book (as unavailable), so archiving always counts.
      invalidateBookLists(qc, { publicToo: [before, status].some((s) => s === "PUBLISHED" || s === "ARCHIVED") });
    },
    onError: (error) => refreshAfterError(qc, error, id),
  });
}
