import type { BookCard } from "@audiobook/shared";
import Image from "next/image";
import Link from "next/link";

import { PlayButton } from "@/components/book/play-button";
import { cn } from "@/lib/utils";

type BookTileProps = {
  book: BookCard;
  /** 0..1 listened fraction; shows a progress bar when present. */
  progress?: number;
  /**
   * Shows the play button. A function cannot cross the server/client boundary, so pass `onPlay`
   * only from a client component (a server parent must omit it).
   */
  onPlay?: () => void;
  /** The play button's accessible name. Defaults to `Play {title}`. */
  playLabel?: string;
  /** The play button shows its spinner. */
  playLoading?: boolean;
  size?: "row" | "grid";
};

// Design system §8.3. Widths: 128 phone, 152 from md, 176 from lg; grids fill their column.
const widthClass = {
  row: "w-32 shrink-0 md:w-[152px] lg:w-44",
  grid: "w-full",
} as const;

// The title and author lines. The skeleton reserves the same lines (two title lines and one author line, the
// tallest a tile gets), so a row does not change height when data arrives.
const textLine = "text-small";

const lift =
  "transition-transform duration-base ease-standard motion-safe:pointer-fine:group-hover:-translate-y-0.5";

export function BookTile({ book, progress, onPlay, playLabel, playLoading, size = "row" }: BookTileProps) {
  const percent = progress === undefined ? undefined : Math.round(Math.min(Math.max(progress, 0), 1) * 100);

  return (
    <div className={cn("group relative", widthClass[size])}>
      <Link href={`/books/${book.slug}`} className="block rounded-sm">
        <div className={cn("relative aspect-square overflow-hidden rounded-sm bg-placeholder", lift)}>
          {book.coverUrl ? (
            <Image
              src={book.coverUrl}
              alt=""
              fill
              sizes="(min-width:1024px) 176px, (min-width:768px) 152px, 128px"
              className="object-cover"
            />
          ) : (
            <div
              data-testid="cover-fallback"
              aria-hidden
              className="flex size-full flex-col justify-between gap-2 p-3"
            >
              <span className="text-h3 line-clamp-3 font-serif break-words">{book.title}</span>
              <span className="text-caption line-clamp-1 text-muted-foreground">{book.authorName}</span>
            </div>
          )}
        </div>
        {percent !== undefined ? (
          <div
            role="progressbar"
            aria-label={`Progress for ${book.title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-placeholder"
          >
            <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
        ) : null}
        <p className={cn(textLine, "mt-2 line-clamp-2 font-medium break-words text-foreground")}>{book.title}</p>
        <p className={cn(textLine, "line-clamp-1 text-muted-foreground")}>{book.authorName}</p>
      </Link>
      {onPlay ? (
        // Overlay matches the cover square; the button sits outside the link (never nested in it).
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 aspect-square",
            lift,
          )}
        >
          <div className="pointer-events-auto absolute right-2 bottom-2 transition-opacity duration-base ease-standard pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100 pointer-coarse:hidden">
            <PlayButton
              size="sm"
              playing={false}
              loading={playLoading}
              label={playLabel ?? `Play ${book.title}`}
              onClick={onPlay}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function BookTileSkeleton({ size = "row" }: { size?: "row" | "grid" }) {
  return (
    <div
      aria-hidden
      className={cn("motion-safe:animate-pulse motion-safe:[animation-duration:1.5s]", widthClass[size])}
    >
      <div className="aspect-square w-full rounded-sm bg-placeholder" />
      <div className="mt-2">
        {["w-11/12", "w-3/4", "w-2/3"].map((width) => (
          <div key={width} data-testid="skeleton-line" className={textLine}>
            <span className={cn("inline-block h-[1em] rounded-sm bg-placeholder align-middle", width)} />
          </div>
        ))}
      </div>
    </div>
  );
}
