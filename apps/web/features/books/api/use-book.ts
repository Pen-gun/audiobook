"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { fetchBook } from "./fetch-book";

/** The one definition of a book query: the page's client hook and the player's `usePlayBook` both use it. */
export function bookQueryOptions(slug: string) {
  return queryOptions({ queryKey: qk.books.detail(slug), queryFn: ({ signal }) => fetchBook(slug, { signal }) });
}

/** The book page's book. The server page seeds the cache, so the first render already has data. */
export function useBook(slug: string) {
  return useQuery(bookQueryOptions(slug));
}
