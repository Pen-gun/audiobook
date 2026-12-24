"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import type { CoverSource } from "./book-cover";
import { coverPalette } from "./cover-palette";

/** A little over the 600ms fade, so the old layer goes only when it is fully covered. */
const FADE_DONE_MS = 650;

type Layer = { id: number; book: CoverSource };

const sameCover = (a: CoverSource, b: CoverSource) => a.coverUrl === b.coverUrl && a.title === b.title;

/**
 * The current cover, blurred and darkened, behind a block of light text. The parent must be `relative isolate` and
 * have the `cover-surface` class. When the book changes, the new cover fades in over the old one.
 */
export function CoverBackdrop({ book, className }: { book: CoverSource; className?: string }) {
  // Bottom first, never more than two: the cover that was current, and the current one fading in over it.
  const [layers, setLayers] = useState<Layer[]>([{ id: 0, book }]);
  const current = layers[layers.length - 1]!;
  if (!sameCover(current.book, book)) setLayers([current, { id: current.id + 1, book }]);

  useEffect(() => {
    if (layers.length < 2) return;
    const timer = setTimeout(() => setLayers((all) => all.slice(-1)), FADE_DONE_MS);
    return () => clearTimeout(timer);
  }, [layers]);

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden", className)}>
      {layers.map((layer, i) => (
        <BackdropLayer key={layer.id} book={layer.book} fadeIn={i > 0} />
      ))}
      {/* At least 70% black everywhere: `cover-surface` text is AA over a white cover only because of this. */}
      <div className="absolute inset-0 bg-linear-to-b from-black/70 to-black/80" />
    </div>
  );
}

function BackdropLayer({ book, fadeIn }: { book: CoverSource; fadeIn: boolean }) {
  const { background, accent } = coverPalette(book.title.trim());
  return (
    <div
      data-testid="backdrop-layer"
      className={cn("absolute inset-0 bg-background", fadeIn && "animate-in duration-600 ease-standard fade-in-0")}
      style={
        book.coverUrl
          ? undefined
          : { backgroundColor: background, backgroundImage: `radial-gradient(circle at 75% 30%, ${accent}, transparent 65%)` }
      }
    >
      {book.coverUrl ? (
        // Scaled past the edges, where a blur turns transparent.
        <Image src={book.coverUrl} alt="" fill sizes="64px" className="scale-150 object-cover blur-2xl saturate-125" />
      ) : null}
    </div>
  );
}
