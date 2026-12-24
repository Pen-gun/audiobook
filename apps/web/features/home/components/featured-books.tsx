"use client";

import type { BookCard } from "@audiobook/shared";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { BookCover } from "@/components/book/book-cover";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { cn } from "@/lib/utils";
import type { Featured } from "../featured";

/** `--cover` is the cover's width everywhere in the hero, the skeleton included. */
export const COVER_WIDTH = "[--cover:min(60vw,17.5rem)] md:[--cover:16rem] lg:[--cover:22.5rem]";

const OPTIONS = {
  align: "center",
  // The first and last covers are centred too, like the others.
  containScroll: false,
  breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
} as const;

// The buttons stay focusable at the ends (aria-disabled, not disabled), so stepping to the end does not lose focus.
const arrowClass =
  "hidden border-0 bg-foreground/15 backdrop-blur-md hover:bg-foreground/25 aria-disabled:opacity-40 aria-disabled:not-focus-visible:opacity-0 md:pointer-fine:inline-flex";

type FeaturedBooksProps = {
  items: Featured[];
  /** The index of the current book. */
  current: number;
  onShow: (index: number) => void;
  setApi: (api: CarouselApi) => void;
};

/** The hero's covers. Several are a carousel that moves only when asked to; a single one is just its cover. */
export function FeaturedBooks({ items, current, onShow, setApi }: FeaturedBooksProps) {
  const coversRef = useRef<HTMLDivElement>(null);

  // A cover that had focus is now out of view, so the new one takes over.
  useLayoutEffect(() => {
    const covers = coversRef.current;
    if (!covers?.contains(document.activeElement)) return;
    covers.querySelector<HTMLElement>("[data-current=true] a")?.focus({ preventScroll: true });
  }, [current]);

  if (items.length === 1) {
    return (
      <div className="mx-auto w-(--cover)">
        <CoverLink book={items[0]!.book} preload />
      </div>
    );
  }

  return (
    // The covers' shadows fall inside the carousel's clipped box: py-10 there, taken back here.
    <Carousel aria-label="Featured books" opts={OPTIONS} setApi={setApi} className="-my-10">
      <div ref={coversRef} className="md:mask-x-from-[calc(100%-2rem)] lg:mask-x-from-[calc(100%-5rem)]">
        {/* The side padding centres the first cover before the script runs, so nothing jumps when it does. */}
        <CarouselContent className="ml-0 cursor-grab touch-pan-y px-[calc(50%-var(--cover)/2-0.5rem)] py-10 active:cursor-grabbing">
          {items.map(({ book }, i) => {
            const isCurrent = i === current;
            return (
              <CarouselItem
                key={book.id}
                aria-label={`${i + 1} of ${items.length}`}
                aria-hidden={!isCurrent}
                data-current={isCurrent}
                className="basis-[calc(var(--cover)+1rem)] px-2"
                // A press on a cover at the edge brings it in. The dots and arrows do the same for the keyboard.
                onClick={isCurrent ? undefined : () => onShow(i)}
              >
                <div
                  inert={!isCurrent}
                  className={cn(
                    "transition-[scale,opacity] duration-slow ease-standard",
                    !isCurrent && "scale-88 opacity-50",
                  )}
                >
                  {/* The covers next to the current one load early, so a swipe never shows an empty square. */}
                  <CoverLink book={book} preload={Math.abs(i - current) <= 1} />
                </div>
              </CarouselItem>
            );
          })}
        </CarouselContent>
      </div>
      <CarouselPrevious
        aria-label="Previous book"
        disabled={false}
        aria-disabled={current === 0}
        onClick={() => onShow(Math.max(current - 1, 0))}
        className={cn(arrowClass, "left-0")}
      />
      <CarouselNext
        aria-label="Next book"
        disabled={false}
        aria-disabled={current === items.length - 1}
        onClick={() => onShow(Math.min(current + 1, items.length - 1))}
        className={cn(arrowClass, "right-0")}
      />
    </Carousel>
  );
}

function CoverLink({ book, preload }: { book: BookCard; preload: boolean }) {
  return (
    <Link href={`/books/${book.slug}`} draggable={false} className="relative block rounded-cover">
      <span className="sr-only">{`${book.title} by ${book.authorName}`}</span>
      <BookCover
        book={book}
        size="large"
        preload={preload}
        sizes="(min-width:1024px) 360px, (min-width:768px) 256px, (min-width:467px) 280px, 60vw"
        className="shadow-cover"
      />
    </Link>
  );
}
