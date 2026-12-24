"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

const PAGE_SIZE = "24";

/** The user list, newest first, filtered by name or email. Needs `user:read`. */
export function useAdminUsers(q: string | null) {
  return useInfiniteQuery({
    queryKey: qk.admin.users.list(q),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.admin.users.$get(
          { query: { limit: PAGE_SIZE, ...(q ? { q } : {}), ...(pageParam ? { cursor: pageParam } : {}) } },
          { init: { signal } },
        ),
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}
