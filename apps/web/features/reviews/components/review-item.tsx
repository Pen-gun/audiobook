"use client";

import { Ellipsis } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { initials } from "@/components/navbar/initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Can } from "@/features/access-control/components/can";
import type { ReviewDto } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { useRemoveReview } from "../api/use-remove-review";
import { Stars } from "./stars";

/** One review, as plain text. `actions` adds the owner's Edit and Delete; others' get a moderator menu. */
export function ReviewItem({
  review,
  bookId,
  slug,
  mine = false,
  actions,
}: {
  review: ReviewDto;
  bookId: string;
  slug: string;
  mine?: boolean;
  actions?: ReactNode;
}) {
  return (
    <article tabIndex={-1} className="flex gap-3 py-4 outline-none" aria-label={mine ? "Your review" : `Review by ${review.user.name}`}>
      <Avatar>
        {review.user.image ? <AvatarImage src={review.user.image} alt="" /> : null}
        <AvatarFallback aria-hidden className="text-xs font-medium">
          {initials(review.user.name, "")}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {mine ? <p className="text-label text-muted-foreground">Your review</p> : null}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-small font-medium">{review.user.name}</span>
          <span role="img" aria-label={`${review.rating} out of 5 stars`}>
            <Stars value={review.rating} />
          </span>
          <span className="text-small text-muted-foreground">· {formatDate(review.updatedAt)}</span>
        </div>
        {review.body ? <p className="text-body max-w-[68ch] break-words whitespace-pre-line">{review.body}</p> : null}
        {actions}
      </div>
      {mine ? null : (
        <Can perm="review:delete:any">
          <RemoveReviewMenu review={review} bookId={bookId} slug={slug} />
        </Can>
      )}
    </article>
  );
}

function RemoveReviewMenu({ review, bookId, slug }: { review: ReviewDto; bookId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const remove = useRemoveReview(bookId, slug);
  // The dialog opens once the menu has closed and focus is back on its button, so Cancel returns there.
  const chosen = useRef(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Review options for ${review.user.name}`}>
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={() => {
            if (chosen.current) setOpen(true);
            chosen.current = false;
          }}
        >
          <DropdownMenuItem variant="destructive" onSelect={() => void (chosen.current = true)}>
            Remove review
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove this review?"
        body="It will be deleted for everyone. This can't be undone."
        confirmLabel="Remove review"
        destructive
        // The review is gone once removed: the section heading is the next best place.
        fallbackFocus={() => document.getElementById("reviews-title")}
        onConfirm={async () => {
          await remove.mutateAsync(review.id);
        }}
      />
    </>
  );
}
