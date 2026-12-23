"use client";

import { CircleAlert, RotateCcw, RotateCw, SkipBack, SkipForward } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { PlayButton } from "@/components/book/play-button";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { durationValueText, formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { currentChapter, effectiveDuration, usePlayer } from "../store";

const UNKNOWN = "--:--";

/** Square cover with a title fallback. `className` sets the size. */
export function PlayerCover({ className }: { className?: string }) {
  const book = usePlayer((s) => s.book);
  if (!book) return null;
  return (
    <div className={cn("relative shrink-0 overflow-hidden rounded-sm bg-muted", className)}>
      {book.coverUrl ? (
        <Image src={book.coverUrl} alt="" fill sizes="320px" className="object-cover" />
      ) : (
        <div aria-hidden className="flex size-full items-center justify-center p-1">
          <span className="text-caption line-clamp-2 text-center font-serif break-words">{book.title}</span>
        </div>
      )}
    </div>
  );
}

/** "Ch. {n} · {author}", or the retry line in the error state. */
export function ChapterLine({ className, retry = true }: { className?: string; retry?: boolean }) {
  const book = usePlayer((s) => s.book);
  const index = usePlayer((s) => s.chapterIndex);
  const status = usePlayer((s) => s.status);
  const play = usePlayer((s) => s.play);
  if (!book) return null;
  if (status === "error" && !retry) {
    return (
      <p className={cn("flex items-center gap-1 text-caption text-destructive", className)}>
        <CircleAlert className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Couldn&apos;t play · Try again</span>
      </p>
    );
  }
  if (status === "error") {
    return (
      <button
        type="button"
        onClick={play}
        className={cn("flex items-center gap-1 text-caption text-destructive", className)}
      >
        <CircleAlert className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Couldn&apos;t play · Try again</span>
      </button>
    );
  }
  return (
    <p className={cn("truncate text-caption text-muted-foreground", className)}>
      Ch. {index + 1} · {book.authorName}
    </p>
  );
}

/** Title (1 line) with the "Finished" caption once the book ended. */
export function BookTitle({ className }: { className?: string }) {
  const title = usePlayer((s) => s.book?.title);
  const ended = usePlayer((s) => s.status === "ended");
  return (
    <p className={cn("truncate text-small font-medium", className)}>
      {title}
      {ended ? <span className="ml-2 text-caption font-normal text-muted-foreground">Finished</span> : null}
    </p>
  );
}

/**
 * Seek slider. While dragging it keeps a local value and calls `seek()` once, on commit,
 * so the progress-sync debounce and the engine see one seek per gesture.
 */
export function SeekSlider({ className }: { className?: string }) {
  const position = usePlayer((s) => s.position);
  const status = usePlayer((s) => s.status);
  const duration = usePlayer((s) => effectiveDuration(s));
  const seek = usePlayer((s) => s.seek);
  const [dragging, setDragging] = useState<number | null>(null);

  const known = duration > 0;
  const value = Math.min(dragging ?? position, known ? duration : 0);
  return (
    <Slider
      value={[value]}
      min={0}
      max={known ? duration : 1}
      step={1}
      disabled={!known || status === "loading"}
      onValueChange={([v]) => setDragging(v ?? 0)}
      onValueCommit={([v = 0]) => {
        seek(v);
        setDragging(null);
      }}
      className={cn("h-6 pointer-coarse:h-11", className)}
      thumbProps={{
        "aria-label": "Seek",
        ...(known ? { "aria-valuetext": durationValueText(value, duration) } : {}),
      }}
    />
  );
}

export function PositionTime({ className }: { className?: string }) {
  const position = usePlayer((s) => s.position);
  const known = usePlayer((s) => effectiveDuration(s) > 0);
  return <span className={cn("text-caption tabular-nums text-muted-foreground", className)}>{known ? formatClock(position) : UNKNOWN}</span>;
}

export function TotalTime({ className }: { className?: string }) {
  const duration = usePlayer((s) => effectiveDuration(s));
  return <span className={cn("text-caption tabular-nums text-muted-foreground", className)}>{duration > 0 ? formatClock(duration) : UNKNOWN}</span>;
}

/** Expanded view: remaining time with a true minus sign. */
export function RemainingTime({ className }: { className?: string }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => effectiveDuration(s));
  return (
    <span className={cn("text-caption tabular-nums text-muted-foreground", className)}>
      {duration > 0 ? `−${formatClock(duration - position)}` : UNKNOWN}
    </span>
  );
}

/** Back 15 · Previous · Play/Pause · Next · Forward 30. `large` is the expanded-player sizing. */
export function TransportControls({ large = false }: { large?: boolean }) {
  const status = usePlayer((s) => s.status);
  const autoplay = usePlayer((s) => s.autoplay);
  const index = usePlayer((s) => s.chapterIndex);
  const count = usePlayer((s) => s.book?.chapters.length ?? 0);
  const chapter = usePlayer(currentChapter);
  const { skip, prevChapter, nextChapter, toggle } = usePlayer.getState();
  const size = large ? "icon-lg" : "icon-md";
  const playing = status === "playing" || (status === "loading" && autoplay);

  return (
    <div className="flex items-center justify-center gap-1">
      <Button type="button" variant="ghost" size={size} aria-label="Back 15 seconds" className="flex-col gap-0" onClick={() => skip(-15)}>
        <RotateCcw aria-hidden />
        <span aria-hidden className="text-caption leading-none tabular-nums">15</span>
      </Button>
      <Button type="button" variant="ghost" size={size} aria-label="Previous chapter" disabled={index === 0} onClick={prevChapter}>
        <SkipBack aria-hidden />
      </Button>
      <PlayButton
        size={large ? "lg" : "md"}
        playing={playing}
        loading={status === "loading"}
        label="Play"
        onClick={toggle}
      />
      <Button type="button" variant="ghost" size={size} aria-label="Next chapter" disabled={!chapter || index >= count - 1} onClick={nextChapter}>
        <SkipForward aria-hidden />
      </Button>
      <Button type="button" variant="ghost" size={size} aria-label="Forward 30 seconds" className="flex-col gap-0" onClick={() => skip(30)}>
        <RotateCw aria-hidden />
        <span aria-hidden className="text-caption leading-none tabular-nums">30</span>
      </Button>
    </div>
  );
}
