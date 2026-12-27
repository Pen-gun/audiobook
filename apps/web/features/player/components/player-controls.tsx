"use client";

import { CircleAlert, RotateCcw, RotateCw, SkipBack, SkipForward } from "lucide-react";
import { useState } from "react";
import { BookCover } from "@/components/book/book-cover";
import { PlayButton } from "@/components/book/play-button";
import { CheckDraw } from "@/components/check-draw";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { durationValueText, formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { currentChapter, effectiveDuration, isLoading, usePlayer, wantsPlayback } from "../store";

const UNKNOWN = "--:--";

/** The current book's cover. `className` sets the width. */
export function PlayerCover({ size = "thumb", className }: { size?: "thumb" | "large"; className?: string }) {
  const book = usePlayer((s) => s.book);
  if (!book) return null;
  return (
    <BookCover book={book} size={size} sizes={size === "thumb" ? "48px" : "420px"} className={cn("shrink-0", className)} />
  );
}

/** The error state's line: says what went wrong and plays the chapter again. */
export function RetryButton({ className }: { className?: string }) {
  const play = usePlayer((s) => s.play);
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

/** "Ch. {n} · {author}", or the retry line in the error state. */
export function ChapterLine({
  className,
  retry = true,
  as: Tag = "p",
}: {
  className?: string;
  retry?: boolean;
  as?: "p" | "span";
}) {
  const book = usePlayer((s) => s.book);
  const index = usePlayer((s) => s.chapterIndex);
  const status = usePlayer((s) => s.status);
  if (!book) return null;
  if (status === "error" && !retry) {
    return (
      <Tag className={cn("flex items-center gap-1 text-caption text-destructive", className)}>
        <CircleAlert className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Couldn&apos;t play · Try again</span>
      </Tag>
    );
  }
  if (status === "error") return <RetryButton className={className} />;
  return (
    <Tag className={cn("block truncate text-caption text-muted-foreground", className)}>
      Ch. {index + 1} · {book.authorName}
    </Tag>
  );
}

/** Title (1 line) with the "Finished" caption once the book ended. */
export function BookTitle({ className, as: Tag = "p" }: { className?: string; as?: "p" | "span" }) {
  const title = usePlayer((s) => s.book?.title);
  const ended = usePlayer((s) => s.status === "ended");
  return (
    <Tag className={cn("block truncate text-small font-medium", className)}>
      {title}
      {ended ? (
        <span className="ml-2 text-caption font-normal text-muted-foreground">
          <CheckDraw className="mr-1 inline size-3.5 align-[-0.2em] text-primary" />
          Finished
        </span>
      ) : null}
    </Tag>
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
  const index = usePlayer((s) => s.chapterIndex);
  const known = duration > 0;
  const disabled = !known || status === "loading";
  const [drag, setDrag] = useState<{ value: number | null; key: string }>({ value: null, key: "" });
  // A drag belongs to one chapter and one enabled stretch; drop it when either changes.
  const dragKey = `${index}:${disabled}`;
  if (drag.key !== dragKey) setDrag({ value: null, key: dragKey });
  const dragging = drag.key === dragKey ? drag.value : null;
  const setDragging = (value: number | null) => setDrag({ value, key: dragKey });

  const value = Math.min(dragging ?? position, known ? duration : 0);
  return (
    <Slider
      value={[value]}
      min={0}
      max={known ? duration : 1}
      step={1}
      disabled={disabled}
      onValueChange={([v]) => setDragging(v ?? 0)}
      onValueCommit={([v = 0]) => {
        // The slider moves in whole seconds, so its last stop can lie just before a fractional end.
        seek(duration - v < 0.5 ? duration : v);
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

/** Back 15 · Previous · Play/Pause · Next · Forward 30. `large` is for the full player: bigger, with the outer icons on the text edges. */
export function TransportControls({ large = false }: { large?: boolean }) {
  const loading = usePlayer(isLoading);
  const playing = usePlayer(wantsPlayback);
  const index = usePlayer((s) => s.chapterIndex);
  const position = usePlayer((s) => s.position);
  const count = usePlayer((s) => s.book?.chapters.length ?? 0);
  const chapter = usePlayer(currentChapter);
  const { skip, prevChapter, nextChapter, toggle } = usePlayer.getState();
  const size = large ? "icon-lg" : "icon-md";
  const icon = large ? "size-6" : undefined;

  return (
    <div className={cn("flex items-center", large ? "-mx-3 justify-between" : "justify-center gap-1")}>
      <Button type="button" variant="ghost" size={size} aria-label="Back 15 seconds" className="flex-col gap-0" onClick={() => skip(-15)}>
        <RotateCcw aria-hidden className={icon} />
        <span aria-hidden className="text-caption leading-none tabular-nums">15</span>
      </Button>
      <Button type="button" variant="ghost" size={size} aria-label="Previous chapter" disabled={index === 0 && position < 1} onClick={prevChapter}>
        <SkipBack aria-hidden className={icon} />
      </Button>
      <PlayButton
        size={large ? "xl" : "md"}
        playing={playing}
        loading={loading}
        label="Play"
        onClick={toggle}
      />
      <Button type="button" variant="ghost" size={size} aria-label="Next chapter" disabled={!chapter || index >= count - 1} onClick={nextChapter}>
        <SkipForward aria-hidden className={icon} />
      </Button>
      <Button type="button" variant="ghost" size={size} aria-label="Forward 30 seconds" className="flex-col gap-0" onClick={() => skip(30)}>
        <RotateCw aria-hidden className={icon} />
        <span aria-hidden className="text-caption leading-none tabular-nums">30</span>
      </Button>
    </div>
  );
}
