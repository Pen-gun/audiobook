"use client";

import { Loader2, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { CoverBackdrop } from "@/components/book/cover-backdrop";
import { Container } from "@/components/container";
import { Button } from "@/components/ui/button";
import type { CarouselApi } from "@/components/ui/carousel";
import type { HomeData, Me } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { featuredBooks, type Featured } from "../featured";
import { firstName } from "../greeting";
import { SIGN_UP_HREF } from "../links";
import type { PlayControl } from "./catalogue-rows";
import { COVER_WIDTH, FeaturedBooks } from "./featured-books";

/** The hero's own row id for `PlayControl`, so its button and a tile of the same book load separately. */
const HERO_ROW = "hero";

type HomeHeroProps = {
  me: Me | null;
  data: HomeData | undefined;
  /** The first load is still running: the hero keeps the space its books will take. */
  pending: boolean;
  play: PlayControl;
};

/**
 * The top of the home page: a headline and one book at a time, on that book's own colour. Phones stack headline,
 * covers, details and dots; from md the covers move to the right. The order in the page is the same.
 */
export function HomeHero({ me, data, pending, play }: HomeHeroProps) {
  const signedIn = !!me;
  const items = useMemo(() => featuredBooks(data, signedIn), [data, signedIn]);
  const several = items.length > 1;
  const { setApi, index, chosenId, show } = useCarouselIndex(items);
  // The list can get shorter when the page refetches.
  const current = Math.min(index, items.length - 1);
  const featured = items[current];
  const hasBooks = pending || !!featured;

  return (
    <section className={cn("cover-surface relative isolate overflow-hidden", COVER_WIDTH)}>
      {featured ? (
        <CoverBackdrop book={featured.book} />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-radial-[at_75%_20%] from-primary/20 to-transparent to-70%"
        />
      )}
      {/* The bottom padding includes the 24px that the catalogue sheet covers. */}
      <Container
        className={cn(
          "flex flex-col gap-6 pt-6 pb-12 text-center md:pt-14 md:pb-20 md:text-left lg:pt-16 lg:pb-24",
          hasBooks && "md:grid md:grid-cols-[5fr_6fr] md:gap-x-6 lg:grid-cols-2 md:gap-y-8",
        )}
      >
        <Headline me={me} className={cn(hasBooks && "md:self-end")} />
        {hasBooks ? (
          // Phones: the covers run to the screen's edges.
          <div className="-mx-4 min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 md:mx-0 md:self-center">
            {featured ? (
              <FeaturedBooks items={items} current={current} onShow={show} setApi={setApi} />
            ) : (
              <div
                aria-hidden
                data-testid="hero-skeleton"
                className="mx-auto aspect-square w-(--cover) rounded-cover bg-placeholder motion-safe:animate-pulse motion-safe:[animation-duration:1.5s]"
              />
            )}
          </div>
        ) : null}
        {/* Without books only a visitor's buttons are left, and phones hide those. */}
        {hasBooks || !me ? (
          <div className={cn("min-w-0 flex-col gap-4 md:flex md:gap-6 md:self-start", hasBooks ? "flex" : "hidden")}>
            {hasBooks ? <Details featured={featured} reserve={several || pending} fade={chosenId !== null} /> : null}
            <Actions me={me} featured={featured} pending={pending} play={play} />
          </div>
        ) : null}
        {/* Says only what the listener chose: not the first book, nor one that a refetch brings. */}
        <p aria-live="polite" className="sr-only">
          {featured && featured.book.id === chosenId ? `${featured.book.title} by ${featured.book.authorName}` : null}
        </p>
        {several ? (
          <div role="group" aria-label="Choose a book" className="flex justify-center md:col-start-2 md:-mt-6">
            {items.map(({ book }, i) => (
              <button
                key={book.id}
                type="button"
                aria-label={`Show ${book.title}`}
                aria-current={i === current ? "true" : undefined}
                onClick={() => show(i)}
                className="group grid size-8 cursor-pointer place-items-center rounded-full"
              >
                <span className="h-2 w-2 rounded-full bg-foreground/50 transition-[width,background-color] duration-base ease-standard group-hover:bg-foreground group-aria-[current]:w-6 group-aria-[current]:bg-foreground" />
              </button>
            ))}
          </div>
        ) : pending ? (
          <div className="h-8 md:col-start-2 md:-mt-6" />
        ) : null}
      </Container>
    </section>
  );
}

/** `chosenId`: the book the listener last moved to, or null before the first move. */
type Position = { index: number; chosenId: string | null };
const START: Position = { index: 0, chosenId: null };

/**
 * Which book is on show. The index lives here and the carousel is told to match it, so a press that comes before the
 * carousel is ready still counts.
 */
function useCarouselIndex(items: Featured[]) {
  const [api, setApi] = useState<CarouselApi>();
  const [position, setPosition] = useState(START);
  const { index } = position;

  // No carousel is on the page: the next one starts afresh, not where the last one stopped.
  if (items.length < 2 && (api || position !== START)) {
    setApi(undefined);
    setPosition(START);
  }

  const show = useCallback(
    (next: number) => {
      const chosenId = items[next]?.book.id ?? null;
      setPosition((was) => (was.index === next ? was : { index: next, chosenId }));
    },
    [items],
  );

  useEffect(() => {
    if (!api) return;
    const onSelect = () => show(api.selectedScrollSnap());
    // The books changed and the carousel measured itself again: nobody moved it.
    const onReInit = () => {
      const next = api.selectedScrollSnap();
      setPosition((was) => (was.index === next ? was : { ...was, index: next }));
    };
    api.on("select", onSelect).on("reInit", onReInit);
    return () => {
      api.off("select", onSelect).off("reInit", onReInit);
    };
  }, [api, show]);

  useEffect(() => {
    if (api && api.selectedScrollSnap() !== index) api.scrollTo(index);
  }, [api, index]);

  return { setApi, show, ...position };
}

function Headline({ me, className }: { me: Me | null; className?: string }) {
  if (me) {
    const first = firstName(me.user.name);
    return (
      <h1 className={cn("text-display min-w-0 text-balance break-words", className)}>
        {first ? `Welcome back, ${first}` : "Welcome back"}
      </h1>
    );
  }
  return (
    <div className={cn("min-w-0", className)}>
      <h1 className="text-display text-balance">
        Great books,
        <br className="hidden md:block" /> read aloud.
      </h1>
      <p className="text-body-lg mt-5 hidden max-w-prose text-muted-foreground md:block">
        Stream classic and new audiobooks for free. Pick up where you left off on any device.
      </p>
    </div>
  );
}

/** The current book's title and author. `reserve` keeps room for two title lines, so a swipe never moves the page. */
function Details({ featured, reserve, fade }: { featured?: Featured; reserve: boolean; fade: boolean }) {
  return (
    <div
      data-testid="hero-details"
      // Two title lines (lh is this element's own), the gap, and the author's 24px line.
      className={cn("text-h2", reserve && "min-h-[calc(2lh+1.75rem)] md:flex md:flex-col md:justify-end")}
    >
      {featured ? (
        <div key={featured.book.id} className={cn(fade && "animate-in duration-slow fade-in-0")}>
          <p className="line-clamp-2 text-balance break-words">{featured.book.title}</p>
          <p className="text-body mt-1 truncate text-muted-foreground">{featured.book.authorName}</p>
        </div>
      ) : null}
    </div>
  );
}

function Actions({ me, featured, pending, play }: Omit<HomeHeroProps, "data"> & { featured?: Featured }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
      {featured ? <ListenButton featured={featured} play={play} /> : pending ? <div className="h-12 md:hidden" /> : null}
      {me ? null : (
        <>
          <Button asChild variant={featured ? "secondary" : "primary"} size="lg" className="hidden md:inline-flex">
            <a href="#catalogue" onClick={browse}>
              Browse books
            </a>
          </Button>
          <Button asChild variant="link" size="lg" className="hidden px-3 md:inline-flex">
            <Link href={SIGN_UP_HREF}>Create free account</Link>
          </Button>
        </>
      )}
    </div>
  );
}

function ListenButton({ featured: { book, start }, play }: { featured: Featured; play: PlayControl }) {
  const loading = play.isLoading(book.slug, HERO_ROW);
  return (
    <Button
      type="button"
      size="lg"
      aria-label={start ? `Resume ${book.title}` : `Listen to ${book.title}`}
      // Not `loading`, which disables: a disabled button would lose the focus.
      aria-busy={loading || undefined}
      onClick={() => play.press(book.slug, HERO_ROW, start)}
      className="min-w-40 md:min-w-0"
    >
      {loading ? <Loader2 aria-hidden data-slot="spinner" className="motion-safe:animate-spin" /> : null}
      <Play aria-hidden fill="currentColor" />
      {start ? "Resume" : "Listen"}
    </Button>
  );
}

/** Scrolls to the catalogue and moves focus to its first row heading (or the region when it has none). */
function browse(event: MouseEvent) {
  const catalogue = document.getElementById("catalogue");
  if (!catalogue) return;
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  catalogue.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  (catalogue.querySelector<HTMLElement>("h2") ?? catalogue).focus({ preventScroll: true });
}
