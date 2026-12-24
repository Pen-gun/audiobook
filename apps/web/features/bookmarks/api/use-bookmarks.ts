"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** `GET /api/bookmarks?bookId=`. Sorted by chapter and position. The player's bookmark button invalidates this key. */
export function bookmarksOptions(bookId: string) {
  return queryOptions({
    queryKey: qk.bookmarks(bookId),
    queryFn: async () => (await unwrap(client.api.bookmarks.$get({ query: { bookId } }))).bookmarks,
  });
}

/** This listener's bookmarks in a book. Pass `enabled` only for a signed-in user. */
export function useBookmarks(bookId: string, enabled: boolean) {
  return useQuery({ ...bookmarksOptions(bookId), enabled });
}
