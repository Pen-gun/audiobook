"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReviewDto } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** `GET /api/reviews/mine/:bookId`. Pass `enabled` only for a signed-in user. */
export function useMyReview(bookId: string, enabled: boolean) {
  return useQuery({
    queryKey: qk.reviews.mine(bookId),
    queryFn: () => unwrap<{ review: ReviewDto | null }>(client.api.reviews.mine[":bookId"].$get({ param: { bookId } })),
    enabled,
  });
}
