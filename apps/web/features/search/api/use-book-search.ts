"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";
import { effectiveSort, toApiQuery, type BrowseParams } from "../browse-query";

/** Infinite book list for the browse params. The library page reuses it with its own params. */
export function useBookSearch(params: BrowseParams) {
  return useInfiniteQuery({
    // Keyed by what the results are ordered by, so an omitted sort and the same explicit default share an entry.
    // `"infinite"` keeps these pages apart from a plain list query under the same params.
    queryKey: [...qk.books.list({ ...toApiQuery(params), sort: effectiveSort(params) }), "infinite"],
    initialPageParam: undefined as string | undefined,
    // The signal cancels the request when the search changes or the page unmounts.
    queryFn: ({ pageParam, signal }) =>
      unwrap(client.api.books.$get({ query: toApiQuery(params, pageParam) }, { init: { signal } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}
