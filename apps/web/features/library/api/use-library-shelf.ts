"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { Paginated } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { SHELF_PAGE_SIZE, type Shelf, type ShelfItem } from "../shelves";

/** One shelf of the listener's library, in pages of 24. */
export function useLibraryShelf(shelf: Shelf) {
  return useInfiniteQuery({
    queryKey: qk.library.shelf(shelf),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap<Paginated<ShelfItem>>(
        client.api.library.$get(
          { query: { shelf, limit: String(SHELF_PAGE_SIZE), ...(pageParam ? { cursor: pageParam } : {}) } },
          { init: { signal } },
        ),
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
