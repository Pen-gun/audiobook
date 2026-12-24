"use client";

import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useIntersectionObserver } from "usehooks-ts";
import { Button } from "@/components/ui/button";

type Query = Pick<
  UseInfiniteQueryResult<InfiniteData<{ items: readonly unknown[] }>>,
  "data" | "hasNextPage" | "isFetching" | "isFetchingNextPage" | "isFetchNextPageError" | "fetchNextPage"
>;

/**
 * What follows a list of pages: the next page loads when the sentinel is 600px from view, or when "Load more" is
 * pressed. The two cannot ask for the same page twice, and a failed page is retried only by "Try again".
 */
export function LoadMore({ query }: { query: Query }) {
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  const inFlight = useRef(false);

  // `fetchNextPage` cancels a request already running for the same page and starts it again, so a second call
  // while one is in flight must not be made at all.
  const more = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    void fetchNextPage().finally(() => {
      inFlight.current = false;
    });
  }, [fetchNextPage]);

  const { ref, isIntersecting } = useIntersectionObserver({ rootMargin: "600px" });
  useEffect(() => {
    if (isIntersecting && hasNextPage && !isFetching && !isFetchNextPageError) more();
  }, [isIntersecting, hasNextPage, isFetching, isFetchNextPageError, more]);

  if (!hasNextPage) {
    return data?.pages.some((page) => page.items.length > 0) ? (
      <p className="text-caption text-center text-muted-foreground">That&apos;s everything.</p>
    ) : null;
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={ref} aria-hidden className="h-px w-full" />
      {isFetchNextPageError ? (
        <>
          <p className="text-small text-muted-foreground">We couldn&apos;t load more books.</p>
          <Button type="button" variant="secondary" onClick={more}>
            Try again
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="secondary"
          loading={isFetchingNextPage}
          disabled={isFetching && !isFetchingNextPage}
          onClick={more}
        >
          Load more
        </Button>
      )}
    </div>
  );
}
