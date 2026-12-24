import Image from "next/image";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { coverMotif, coverPalette, type CoverMotif } from "./cover-palette";

export type CoverSource = { title: string; authorName: string; coverUrl: string | null };

type BookCoverProps = {
  book: CoverSource;
  /** `thumb` is for covers under 64px: a designed one shows only the title's first letter. */
  size: "thumb" | "tile" | "large";
  /** The image's `sizes`. */
  sizes: string;
  preload?: boolean;
  /** Sets the width; the cover is always square. */
  className?: string;
};

/**
 * A book's cover: its art, or a designed one in the title's own colours. Decorative, because the title is always
 * next to it. Spans, so it can also sit in a button or a paragraph.
 */
export function BookCover({ book, size, sizes, preload, className }: BookCoverProps) {
  return (
    <span
      className={cn(
        "relative block aspect-square overflow-hidden bg-placeholder",
        // A hairline edge, so a cover close to the page colour still has a shape.
        "after:absolute after:inset-0 after:rounded-[inherit] after:inset-ring after:inset-ring-foreground/10",
        size === "thumb" ? "rounded-sm" : "rounded-cover",
        className,
      )}
    >
      {book.coverUrl ? (
        <Image src={book.coverUrl} alt="" fill preload={preload} sizes={sizes} className="object-cover" />
      ) : (
        <DesignedCover book={book} size={size} />
      )}
    </span>
  );
}

// Text sizes follow the cover's own width (cqi), with a floor for small tiles. Long titles get a smaller step.
const LONG_TITLE = 30;
const titleClass = {
  tile: "line-clamp-3 text-[max(0.875rem,11cqi)]",
  large: "line-clamp-4 text-[10.5cqi]",
} as const;
const longTitleClass = "line-clamp-4 text-[max(0.75rem,8.5cqi)]";

function DesignedCover({ book, size }: { book: CoverSource; size: BookCoverProps["size"] }) {
  const title = book.title.trim();
  const { background, foreground, accent } = coverPalette(title);

  if (size === "thumb") {
    return (
      <span
        data-testid="cover-fallback"
        aria-hidden
        className="text-h3 flex size-full items-center justify-center font-serif"
        style={{ backgroundColor: background, color: foreground }}
      >
        {firstLetter(title)}
      </span>
    );
  }

  return (
    <span
      data-testid="cover-fallback"
      aria-hidden
      className="@container absolute inset-0 block"
      style={{ backgroundColor: background, color: foreground }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" style={{ color: accent }}>
        {motifs[coverMotif(title)]}
      </svg>
      {/* Its own flat background: a longer title covers more of the motif, and text never sits on the drawing. */}
      <span
        className="absolute inset-x-0 bottom-0 flex flex-col gap-[2.5cqi] px-[8cqi] pt-[6cqi] pb-[7cqi]"
        style={{ backgroundColor: background }}
      >
        <span
          className={cn(
            "font-serif font-medium tracking-tight break-words",
            title.length > LONG_TITLE ? longTitleClass : titleClass[size],
            // After the size: `cn` lets a font size replace an earlier line height.
            "leading-[1.12]",
          )}
        >
          {title}
        </span>
        <span className="line-clamp-1 text-[max(0.6875rem,5.5cqi)] leading-[1.3] break-all">{book.authorName}</span>
      </span>
    </span>
  );
}

/** The first whole character, upper-cased. A segmenter keeps accents and joined emoji in one piece. */
function firstLetter(title: string): string {
  const [first] = new Intl.Segmenter().segment(title);
  return first?.segment.toUpperCase() ?? "";
}

// Drawn in the accent on a 100 x 100 square. The text block covers the lower third or more.
const motifs: Record<CoverMotif, ReactNode> = {
  sun: (
    <g fill="currentColor">
      <circle cx="50" cy="66" r="58" opacity="0.18" />
      <circle cx="50" cy="66" r="45" opacity="0.3" />
      <circle cx="50" cy="66" r="32" />
    </g>
  ),
  arches: (
    <g fill="none" stroke="currentColor" strokeWidth="6">
      {[10, 21, 32, 43].map((r) => (
        <path key={r} d={`M${50 - r} 100V56a${r} ${r} 0 0 1 ${2 * r} 0V100`} />
      ))}
    </g>
  ),
  waves: (
    <g fill="none" stroke="currentColor" strokeWidth="4">
      {[8, 19, 30, 41, 52, 63, 74].map((y) => (
        <path key={y} d={`M-5 ${y}q13.75 -13 27.5 0t27.5 0t27.5 0t27.5 0`} />
      ))}
    </g>
  ),
  petals: (
    <g fill="currentColor">
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3].map((column) => (
          <path
            key={`${row}-${column}`}
            // A leaf between two corners of its cell; neighbours mirror it.
            d={(row + column) % 2 ? "M0 0A25 25 0 0 1 25 25A25 25 0 0 1 0 0" : "M25 0A25 25 0 0 1 0 25A25 25 0 0 1 25 0"}
            transform={`translate(${column * 25} ${row * 25})`}
          />
        )),
      )}
    </g>
  ),
};
