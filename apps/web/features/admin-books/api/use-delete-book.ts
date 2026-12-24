"use client";

import type { AdminBook } from "@audiobook/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrapVoid } from "@/lib/unwrap";
import { forgetPublicBook, invalidateBookLists, sameUser } from "./book-cache";

/** Deletes an archived book for good (super admin). The dialog shows a failure, so there is no toast for it. */
export function useDeleteBook({ id, slug }: Pick<AdminBook, "id" | "slug">) {
  const qc = useQueryClient();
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
    mutationFn: () => unwrapVoid(client.api.admin.books[":id"].$delete({ param: { id } })),
    onMutate: () => ({ stillSameUser: sameUser(qc) }),
    onSuccess: async (_data, _vars, { stillSameUser }) => {
      if (!stillSameUser()) return;
      deleted.current = true;
      await qc.cancelQueries({ queryKey: qk.admin.books.detail(id) });
      forgetPublicBook(qc, slug);
      invalidateBookLists(qc, { publicToo: true });
    },
    onError: () => void qc.invalidateQueries({ queryKey: qk.admin.books.detail(id) }),
  });
}
