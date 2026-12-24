"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";
import { toApiQuery, type BrowseParams } from "../hooks/use-browse-params";

/** Infinite book list for the browse params. The library page reuses it with its own params. */
export function useBookSearch(params: BrowseParams) {
  const query = toApiQuery(params);
  return useInfiniteQuery({
    // `"infinite"` keeps these pages apart from a plain list query under the same params.
    queryKey: [...qk.books.list(query), "infinite"],
    initialPageParam: undefined as string | undefined,
    // The signal cancels the request when the search changes or the page unmounts.
    queryFn: ({ pageParam, signal }) =>
      unwrap(client.api.books.$get({ query: toApiQuery(params, pageParam) }, { init: { signal } })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}
