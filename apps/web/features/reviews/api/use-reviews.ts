"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReviewDto } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

export const REVIEWS_PAGE_SIZE = 10;

/** `GET /api/reviews?bookId=&cursor=&limit=10`: public, newest first, in pages. */
export function useReviews(bookId: string) {
  return useInfiniteQuery({
    queryKey: qk.reviews.list(bookId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        client.api.reviews.$get(
          { query: { bookId, limit: String(REVIEWS_PAGE_SIZE), ...(pageParam ? { cursor: pageParam } : {}) } },
          { init: { signal } },
        ),
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Every loaded review once: a review can move between pages while someone reads (the cursor is an offset). */
export function uniqueReviews(pages: readonly { items: readonly ReviewDto[] }[] | undefined): ReviewDto[] {
  const seen = new Map<string, ReviewDto>();
  for (const page of pages ?? []) for (const review of page.items) if (!seen.has(review.id)) seen.set(review.id, review);
  return [...seen.values()];
}
