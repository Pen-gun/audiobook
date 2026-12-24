"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import type { ProgressRow } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** `GET /api/progress/:bookId`. The cache holds `{ progress }` exactly as the player caches it. */
export function bookProgressOptions(bookId: string) {
  return queryOptions({
    queryKey: qk.progress.book(bookId),
    queryFn: () =>
      unwrap<{ progress: ProgressRow | null }>(client.api.progress[":bookId"].$get({ param: { bookId } })),
  });
}

/** This listener's place in a book. Pass `enabled` only for a signed-in user. */
export function useBookProgress(bookId: string, enabled: boolean) {
  return useQuery({ ...bookProgressOptions(bookId), enabled });
}
