"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ReviewDto } from "@/lib/api-types";
import { useUpsertReview } from "../api/use-upsert-review";
import { StarInput } from "./star-input";

const BODY_MAX = 2000;

/** Post a review, or change the listener's own (`existing`). A failed post keeps everything typed. */
export function ReviewForm({
  bookId,
  slug,
  existing,
  onDone,
  onCancel,
  focusOnMount,
}: {
  bookId: string;
  slug: string;
  existing?: ReviewDto;
  /** The review was saved. */
  onDone?: () => void;
  onCancel?: () => void;
  /** Opened by the listener (Edit): the keyboard goes to the stars. */
  focusOnMount?: boolean;
}) {
  const id = useId();
  const upsert = useUpsertReview(bookId, slug);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [body, setBody] = useState(existing?.body ?? "");
  const [missingRating, setMissingRating] = useState(false);
  /** Covers the gap between a click and the mutation's pending state. */
  const sending = useRef(false);
  const groupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusOnMount) {
      const group = groupRef.current;
      (group?.querySelector<HTMLElement>("[role=radio][aria-checked=true]") ?? group?.querySelector<HTMLElement>("[role=radio]"))?.focus();
    }
  }, [focusOnMount]);

  function submit() {
    if (sending.current || upsert.isPending) return;
    if (rating === 0) {
      setMissingRating(true);
      // The error sits next to the stars: take the keyboard there.
      groupRef.current?.querySelector<HTMLElement>("[role=radio]")?.focus();
      return;
    }
    sending.current = true;
    const text = body.trim();
    upsert.mutate(
      { rating, ...(text ? { body: text } : {}) },
      {
        onSuccess: () => onDone?.(),
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  }

  return (
    <form
      aria-label={existing ? "Edit your review" : "Your review"}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4 rounded-md border border-border p-4"
    >
      <div className="flex flex-col gap-2">
        <StarInput
          value={rating}
          onChange={(next) => {
            setRating(next);
            setMissingRating(false);
          }}
          describedBy={missingRating ? `${id}-rating-error` : undefined}
          invalid={missingRating}
          groupRef={groupRef}
          disabled={upsert.isPending}
        />
        {missingRating ? (
          <p id={`${id}-rating-error`} role="alert" className="text-small flex items-start gap-1 text-destructive">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            Choose a rating.
          </p>
        ) : null}
      </div>
      <FormField id={`${id}-body`} label="Review (optional)" helper={`${body.length}/${BODY_MAX}`}>
        {(control) => (
          <Textarea
            {...control}
            value={body}
            maxLength={BODY_MAX}
            readOnly={upsert.isPending}
            onChange={(e) => setBody(e.target.value.slice(0, BODY_MAX))}
          />
        )}
      </FormField>
      {upsert.isError ? (
        <p role="alert" className="text-small text-destructive">
          {upsert.error.message}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" disabled={upsert.isPending} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={upsert.isPending} aria-disabled={rating === 0 || undefined} className={rating === 0 ? "opacity-50" : undefined}>
          {existing ? "Save review" : "Post review"}
        </Button>
      </div>
    </form>
  );
}
