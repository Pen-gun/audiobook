"use client";

import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/states/empty-state";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { useRequireListener } from "@/features/auth/hooks/use-gate";
import type { BookDetail } from "@/lib/api-types";
import { useDeleteOwnReview } from "../api/use-delete-own-review";
import { useMyReview } from "../api/use-my-review";
import { uniqueReviews, useReviews } from "../api/use-reviews";
import { RatingSummary } from "./rating-summary";
import { ReviewForm } from "./review-form";
import { ReviewItem } from "./review-item";

function YourReview({ book }: { book: BookDetail }) {
  const me = useMe();
  const mine = useMyReview(book.id, !!me.data);
  const requireListener = useRequireListener();
  const remove = useDeleteOwnReview(book.id, book.slug);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (me.isPending) return null;
  if (!me.data) {
    return (
      <div>
        <Button type="button" variant="secondary" onClick={() => void requireListener("review")}>
          Rate this book
        </Button>
      </div>
    );
  }
  if (mine.isPending) return <Skeleton aria-hidden className="h-24 w-full" />;

  const review = mine.data?.review ?? null;
  if (!review) return <ReviewForm bookId={book.id} slug={book.slug} />;
  if (editing) {
    return (
      <ReviewForm
        bookId={book.id}
        slug={book.slug}
        existing={review}
        onDone={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }
  return (
    <>
      <ReviewItem
        review={review}
        bookId={book.id}
        slug={book.slug}
        mine
        actions={
          <div className="mt-1 flex gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </div>
        }
      />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete your review?"
        body="This can't be undone."
        confirmLabel="Delete review"
        destructive
        onConfirm={async () => {
          await remove.mutateAsync();
        }}
      />
    </>
  );
}

/** The rating summary, the listener's own review or form, and everyone else's reviews in pages of 10. */
export function ReviewsSection({ book }: { book: BookDetail }) {
  const me = useMe();
  const reviews = useReviews(book.id);
  const mine = useMyReview(book.id, !!me.data);
  const myId = me.data?.user.id;
  // Until we know whether the listener has a review, the empty state must not flash.
  const hasOwn = !!me.data && (mine.isPending || !!mine.data?.review);

  // Your own review is shown above, so it is left out here.
  const others = useMemo(
    () => uniqueReviews(reviews.data?.pages).filter((r) => !myId || r.user.id !== myId),
    [reviews.data, myId],
  );

  return (
    <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
      <h2 id="reviews-title" className="text-h2">
        Reviews
      </h2>
      <RatingSummary avg={book.ratingAvg} count={book.ratingCount} />
      <YourReview book={book} />
      {reviews.isPending ? (
        <div aria-hidden className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : reviews.isError && !reviews.data ? (
        <SectionError message="We couldn't load reviews." onRetry={() => void reviews.refetch()} />
      ) : others.length === 0 && !reviews.hasNextPage ? (
        hasOwn ? null : <EmptyState title="No reviews yet" body="Be the first to share what you thought." />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {others.map((review) => (
              <li key={review.id}>
                <ReviewItem review={review} bookId={book.id} slug={book.slug} />
              </li>
            ))}
          </ul>
          {reviews.hasNextPage ? (
            <div>
              <Button
                type="button"
                variant="secondary"
                loading={reviews.isFetchingNextPage}
                onClick={() => void reviews.fetchNextPage()}
              >
                Show more reviews
              </Button>
              {reviews.isFetchNextPageError ? (
                <p role="alert" className="text-small mt-2 text-destructive">
                  We couldn&apos;t load more reviews.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
