"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

type BookRowProps = {
  title: string;
  href?: string;
  /**
   * Each child becomes one list item in the scroller. Pass direct elements, not Fragments:
   * `Children.map` treats a Fragment as a single child.
   */
  children: ReactNode;
  headingId: string;
};

// Design system §8.4. Show all has -mr-3 to cancel its padding, so the text ends at the container edge.
// Below md the scroller bleeds to the screen edges (px-4 keeps the first tile on the gutter); -mt-1/pt-1 and
// the side padding leave room for focus rings, which the scroller would otherwise clip.
// Prev/next show only under pointer: fine, once the row overflows.
/** The scroller's classes, shared with the home skeleton so its clipping edge matches the real rows. */
export const ROW_LIST_CLASS =
  "-mx-4 -mt-1 flex snap-x snap-proximity scroll-px-4 gap-4 overflow-x-auto px-4 pt-1 pb-2 md:-mx-1 md:scroll-px-1 md:px-1 motion-safe:scroll-smooth [scrollbar-width:none] pointer-fine:[scrollbar-width:thin]";

export function BookRow({ title, href, children, headingId }: BookRowProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const count = Children.count(children);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => setOverflowing(list.scrollWidth > list.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const item of Array.from(list.children)) observer.observe(item);
    return () => observer.disconnect();
  }, [count]);

  const scrollByPage = useCallback((direction: 1 | -1) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * list.clientWidth * 0.8 });
  }, []);

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id={headingId} tabIndex={-1} className="text-h2">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {overflowing ? (
            <div className="hidden items-center gap-1 md:pointer-fine:flex">
              <Button variant="ghost" size="icon-sm" aria-label="Scroll left" onClick={() => scrollByPage(-1)}>
                <ChevronLeft aria-hidden />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Scroll right" onClick={() => scrollByPage(1)}>
                <ChevronRight aria-hidden />
              </Button>
            </div>
          ) : null}
          {href ? (
            <Button asChild variant="link" size="sm" className="-mr-3">
              <Link href={href}>
                Show all
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
      {/* role="list" keeps list semantics in Safari/VoiceOver, which drops them for list-style: none. */}
      <ul
        role="list"
        ref={listRef}
        className={ROW_LIST_CLASS}
      >
        {Children.map(children, (child) => (
          <li className="shrink-0 snap-start">{child}</li>
        ))}
      </ul>
    </section>
  );
}
