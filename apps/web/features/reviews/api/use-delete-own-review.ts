"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";
import { currentUserId, invalidateReviewQueries } from "./invalidate-review-queries";

/**
 * Deletes the listener's own review. The confirm dialog shows a failure and stays open, so the global toast
 * is off. The review leaves the screen only once the API agrees.
 */
export function useDeleteOwnReview(bookId: string, slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: () => unwrapVoid(client.api.reviews[":bookId"].$delete({ param: { bookId } })),
    onMutate: () => ({ userId: currentUserId(queryClient) }),
    onSuccess: (_data, _vars, context) => {
      if (context?.userId === currentUserId(queryClient)) {
        queryClient.setQueryData(qk.reviews.mine(bookId), { review: null });
      }
    },
    onSettled: () => invalidateReviewQueries(queryClient, bookId, slug),
  });
}
