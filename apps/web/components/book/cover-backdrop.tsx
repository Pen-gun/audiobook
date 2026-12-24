"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import type { CoverSource } from "./book-cover";
import { coverPalette } from "./cover-palette";

/** A little over the 600ms fade, so the old layer goes only when it is fully covered. */
const FADE_DONE_MS = 650;

/**
 * Keeps a cover's colour while limiting how light it gets. Saturating first lifts muted covers, and leaves neon ones as
 * they are, since a channel cannot pass full. Then brighter, for the dark ones, and flatter: contrast(0.65) puts every
 * channel between 17.5% and 82.5%, whatever the cover. The scrim takes at least 64% off that, so a white cover ends
 * just under #4d4d4d, the lightest that the `cover-surface` colours are checked against. e2e/design.spec.ts measures it.
 */
const TONE =
  "scale-125 [--blur:2.5rem] [filter:saturate(3)_brightness(1.3)_contrast(0.65)_blur(var(--blur))] md:[--blur:6rem]";
const SCRIM = "bg-linear-to-b from-black/64 to-black/72";

/** `ready`: the image has loaded or failed, or there is none, so the layer can fade in. */
type Layer = { id: number; book: CoverSource; ready: boolean };

const newLayer = (id: number, book: CoverSource): Layer => ({ id, book, ready: !book.coverUrl });
const sameCover = (a: CoverSource, b: CoverSource) => a.coverUrl === b.coverUrl && a.title === b.title;

/**
 * The current cover, blurred and darkened, behind a block of light text. The parent must be `relative isolate` and
 * have the `cover-surface` class. When the book changes, the old cover stays until the new one has loaded and faded in.
 */
export function CoverBackdrop({ book, className }: { book: CoverSource; className?: string }) {
  // Bottom first, never more than two: the cover on show, and the current one waiting or fading in over it.
  const [layers, setLayers] = useState<Layer[]>([newLayer(0, book)]);
  const current = layers[layers.length - 1]!;
  if (!sameCover(current.book, book)) {
    // A cover that never got to show is skipped: the one below it stays.
    const shown = current.ready ? current : layers[0]!;
    setLayers([shown, newLayer(current.id + 1, book)]);
  }

  const markReady = useCallback((id: number) => {
    setLayers((all) => all.map((layer) => (layer.id === id ? { ...layer, ready: true } : layer)));
  }, []);

  const fadingId = layers.length > 1 && current.ready ? current.id : null;
  useEffect(() => {
    if (fadingId === null) return;
    const timer = setTimeout(() => setLayers((all) => all.slice(-1)), FADE_DONE_MS);
    return () => clearTimeout(timer);
  }, [fadingId]);

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden", className)}>
      {layers.map((layer, i) => (
        <BackdropLayer key={layer.id} layer={layer} onTop={i > 0} onReady={markReady} />
      ))}
      <div className={cn("absolute inset-0", SCRIM)} />
    </div>
  );
}

type BackdropLayerProps = { layer: Layer; onTop: boolean; onReady: (id: number) => void };

function BackdropLayer({ layer: { id, book, ready }, onTop, onReady }: BackdropLayerProps) {
  // Stable, because next/image requests the image again when `onError` changes.
  const settle = useCallback(() => onReady(id), [onReady, id]);
  const { background, accent } = coverPalette(book.title.trim());
  return (
    <div
      data-testid="backdrop-layer"
      className={cn(
        "absolute inset-0 bg-background",
        onTop && (ready ? "animate-in duration-600 ease-standard fade-in-0" : "opacity-0"),
      )}
    >
      {/* Scaled past the edges, where a blur turns transparent. */}
      {book.coverUrl ? (
        <Image
          src={book.coverUrl}
          alt=""
          fill
          sizes="64px"
          // Not lazy: the old cover stays until this one has loaded.
          loading="eager"
          onLoad={settle}
          onError={settle}
          // Stretched, not cropped: a wide hero would lose the colour at the cover's edges.
          className={cn("object-fill", TONE)}
        />
      ) : (
        <div
          data-testid="backdrop-palette"
          className={cn("absolute inset-0", TONE)}
          style={{
            backgroundColor: background,
            backgroundImage: `radial-gradient(circle at 75% 30%, color-mix(in srgb, ${accent} 25%, transparent), transparent 65%)`,
          }}
        />
      )}
    </div>
  );
}
