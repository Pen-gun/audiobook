"use client";

import type { AdminBook } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useIsMounted } from "usehooks-ts";
import { ApiError } from "@/lib/api-error";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrapVoid } from "@/lib/unwrap";
import { forgetPublicBook, invalidateBookLists, refreshAfterError, sameUser } from "./book-cache";
import { checkStatus } from "./check-status";

/**
 * Deletes the book on screen for good (super admin), if it is still in the status shown (see checkStatus). A book
 * that is already gone counts as deleted. The dialog shows a failure, so there is no toast for it.
 */
export function useDeleteBook({ id, slug, status }: Pick<AdminBook, "id" | "slug" | "status">) {
  const qc = useQueryClient();
  const isMounted = useIsMounted();
  // The editor still shows the book until the page changes, and would fetch it again if it left the cache now.
  const deleted = useRef(false);
  useEffect(
    () => () => {
      if (deleted.current) qc.removeQueries({ queryKey: qk.admin.books.detail(id) });
    },
    [qc, id],
  );

  return useMutation({
    meta: { toast: false },
    mutationFn: async () => {
      try {
        await checkStatus(qc, { id, status });
        await unwrapVoid(client.api.admin.books[":id"].$delete({ param: { id } }));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "BOOK_NOT_FOUND") throw error;
      }
    },
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (_data, _vars, { stillSameUser }) => {
      if (!stillSameUser()) return;
      deleted.current = true;
      await qc.cancelQueries({ queryKey: qk.admin.books.detail(id) });
      if (!isMounted()) qc.removeQueries({ queryKey: qk.admin.books.detail(id) }); // the cleanup above has run
      forgetPublicBook(qc, slug);
      invalidateBookLists(qc, { publicToo: true });
    },
    onError: (error) => refreshAfterError(qc, error, id),
  });
}
