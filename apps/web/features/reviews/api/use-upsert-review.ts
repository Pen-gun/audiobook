"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api-error";
import type { ReviewDto } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { currentUserId, invalidateReviewQueries } from "./invalidate-review-queries";

/**
 * `mutate({ rating, body? })` posts or replaces the listener's review. The form shows the API message under
 * itself, so the global toast is off; a 429 (10 writes per minute) also gets a toast, which is what the user
 * notices when the form is out of view.
 */
export function useUpsertReview(bookId: string, slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: ({ rating, body }: { rating: number; body?: string }) =>
      unwrap<{ review: ReviewDto }>(client.api.reviews[":bookId"].$put({ param: { bookId }, json: { rating, body } })),
    onMutate: () => ({ userId: currentUserId(queryClient) }),
    onSuccess: (res, _vars, context) => {
      // Not into another user's cache, if someone else signed in meanwhile.
      if (context?.userId === currentUserId(queryClient)) {
        queryClient.setQueryData(qk.reviews.mine(bookId), { review: res.review });
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 429) toast.error(error.message);
    },
    onSettled: () => invalidateReviewQueries(queryClient, bookId, slug),
  });
}
