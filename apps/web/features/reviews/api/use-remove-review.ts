"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";
import { invalidateReviewQueries } from "./invalidate-review-queries";

/** Moderation: `mutateAsync(reviewId)` removes anyone's review (`review:delete:any`). The confirm dialog shows a failure. */
export function useRemoveReview(bookId: string, slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: (reviewId: string) => unwrapVoid(client.api.reviews.id[":reviewId"].$delete({ param: { reviewId } })),
    onSettled: () => invalidateReviewQueries(queryClient, bookId, slug),
  });
}
