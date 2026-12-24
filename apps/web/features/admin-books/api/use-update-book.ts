"use client";

import type { UpdateBookBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { invalidateBookLists, sameUser, storeBook } from "./book-cache";

/** Saves details or the cover key. The caller shows a failure, so there is no toast for it. */
export function useUpdateBook(id: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: async (body: UpdateBookBody) =>
      (await unwrap(client.api.admin.books[":id"].$patch({ param: { id }, json: body }))).book,
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (book, _body, { stillSameUser }) => {
      if (!stillSameUser()) return;
      await storeBook(qc, book);
      invalidateBookLists(qc, { publicToo: book.status === "PUBLISHED" });
    },
    // The change may have reached the server although its answer did not.
    onError: () => void qc.invalidateQueries({ queryKey: qk.admin.books.detail(id) }),
  });
}
