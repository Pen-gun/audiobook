"use client";

import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import { useRef } from "react";
import { Button } from "@/components/ui/button";

type Query = Pick<
  UseInfiniteQueryResult<unknown>,
  "hasNextPage" | "isFetchingNextPage" | "isFetchNextPageError" | "fetchNextPage"
>;

/** Loads the next page of an admin list on click, once per click. Nothing when there is no next page. */
export function LoadMoreButton({ query }: { query: Query }) {
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  // fetchNextPage restarts a running request for the same page, so a second click must not reach it.
  const inFlight = useRef(false);
  if (!hasNextPage) return null;

  function more() {
    if (inFlight.current) return;
    inFlight.current = true;
    void fetchNextPage().finally(() => {
      inFlight.current = false;
    });
  }

  return (
    <div className="mt-4 flex flex-col items-start gap-2">
      {isFetchNextPageError ? (
        <p role="alert" className="text-small text-destructive">
          We couldn&apos;t load more.
        </p>
      ) : null}
      <Button variant="secondary" loading={isFetchingNextPage} onClick={more}>
        {isFetchNextPageError ? "Try again" : "Load more"}
      </Button>
    </div>
  );
}
