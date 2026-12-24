"use client";

import type { CreateBookBody } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { invalidateBookLists, refreshAfterError, sameUser, storeBook } from "./book-cache";

/** Creates a draft. The form shows a failure, so there is no toast for it. */
export function useCreateBook() {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: async (body: CreateBookBody) => (await unwrap(client.api.admin.books.$post({ json: body }))).book,
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (book, _body, { stillSameUser }) => {
      if (!stillSameUser()) return;
      await storeBook(qc, book);
      invalidateBookLists(qc, { publicToo: false });
    },
    onError: (error) => refreshAfterError(qc, error),
  });
}
