"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import type { CoverSource } from "./book-cover";
import { coverPalette } from "./cover-palette";

/** A little over the 600ms fade, so the old layer goes only when it is fully covered. */
const FADE_DONE_MS = 650;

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
      {/* At least 70% black everywhere: `cover-surface` text is AA over a white cover only because of this. */}
      <div className="absolute inset-0 bg-linear-to-b from-black/70 to-black/80" />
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
      style={
        book.coverUrl
          ? undefined
          : { backgroundColor: background, backgroundImage: `radial-gradient(circle at 75% 30%, ${accent}, transparent 65%)` }
      }
    >
      {book.coverUrl ? (
        // Scaled past the edges, where a blur turns transparent.
        <Image
          src={book.coverUrl}
          alt=""
          fill
          sizes="64px"
          // Not lazy: the old cover stays until this one has loaded.
          loading="eager"
          onLoad={settle}
          onError={settle}
          className="scale-150 object-cover blur-2xl saturate-125"
        />
      ) : null}
    </div>
  );
}
