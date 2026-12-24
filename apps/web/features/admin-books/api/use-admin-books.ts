"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";
import type { AdminBooksParams } from "../hooks/use-admin-books-params";

const PAGE_SIZE = "24";

/** The books the caller may see, page by page. The API decides which: nothing is filtered here. */
export function useAdminBooks({ q, status }: AdminBooksParams, { enabled = true } = {}) {
  return useInfiniteQuery({
    enabled,
    queryKey: qk.admin.books.list({ q, status }),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.admin.books.$get(
          {
            query: {
              ...(q ? { q } : {}),
              ...(status ? { status } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
              limit: PAGE_SIZE,
            },
          },
          { init: { signal } },
        ),
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}
