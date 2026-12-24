"use client";

import type { AdminBook } from "@audiobook/shared";
import { useQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";

/** One book in any status, with its chapters. The editor page seeds it from the server. */
export function useAdminBook(id: string) {
  return useQuery<AdminBook>({
    queryKey: qk.admin.books.detail(id),
    queryFn: async ({ signal }) =>
      (await unwrap(client.api.admin.books[":id"].$get({ param: { id } }, { init: { signal } }))).book,
  });
}
