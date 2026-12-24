"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { usePlayBook } from "@/features/player/api/use-play-book";
import { currentChapter, usePlayer, wantsPlayback } from "@/features/player/store";
import { useBookProgress } from "@/features/progress/api/use-book-progress";
import type { BookDetail } from "@/lib/api-types";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

const SHOWN = 20;

/** The chapters, each a button that plays it from the start. The current one is marked. */
export function ChapterList({ book }: { book: BookDetail }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  // The button that revealed the rest is gone: focus goes to the first chapter it revealed, or to the
  // heading when the chapters are disabled (a premium book).
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!all) return;
    const revealed = list.current?.querySelectorAll<HTMLButtonElement>("button")[SHOWN];
    (revealed && !revealed.disabled ? revealed : heading.current)?.focus();
  }, [all]);
  const me = useMe();
  const progress = useBookProgress(book.id, !!me.data).data?.progress ?? null;
  const { playBook } = usePlayBook();
  const playerChapterId = usePlayer((s) => (s.book?.id === book.id ? (currentChapter(s)?.id ?? null) : null));
  const playing = usePlayer((s) => s.book?.id === book.id && wantsPlayback(s));
  const disabled = book.accessLevel === "PREMIUM";

  if (book.chapters.length === 0) return null;

  // The loaded player knows better than the saved progress.
  const currentId = playerChapterId ?? progress?.chapterId ?? null;
  const rows = all ? book.chapters : book.chapters.slice(0, SHOWN);

  return (
    <section aria-labelledby="chapters-title" className="flex flex-col items-start gap-4">
      <h2 ref={heading} id="chapters-title" tabIndex={-1} className="text-h2 outline-none">
        Chapters
      </h2>
      <ol ref={list} className="flex w-full flex-col">
        {rows.map((chapter) => {
          const current = chapter.id === currentId;
          return (
            <li key={chapter.id} className="relative">
              <button
                type="button"
                aria-label={`Play chapter ${chapter.order}: ${chapter.title}`}
                aria-current={current ? "true" : undefined}
                disabled={disabled}
                onClick={() => void playBook(book, { chapterId: chapter.id, positionSec: 0 })}
                className={cn(
                  // pr-28 leaves room for the caption and duration, which sit outside the button so that its
                  // visible text is inside its accessible name (WCAG 2.5.3).
                  "text-small flex min-h-11 w-full items-center gap-4 rounded-sm border-l-2 py-2 pr-28 pl-3 text-left transition-colors duration-fast ease-standard hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
                  current ? "border-primary bg-accent" : "border-transparent",
                )}
              >
                <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">{chapter.order}</span>{" "}
                <span className="min-w-0 flex-1 break-words">{chapter.title}</span>
              </button>
              <span
                aria-hidden
                className="text-small pointer-events-none absolute inset-y-0 right-3 flex items-center gap-3 text-muted-foreground"
              >
                {current ? (
                  <span className="text-caption">{playing && chapter.id === playerChapterId ? "Now" : "Last played"}</span>
                ) : null}
                <span className="tabular-nums">{chapter.durationSec > 0 ? formatClock(chapter.durationSec) : "—"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {!all && book.chapters.length > SHOWN ? (
        <Button type="button" variant="secondary" onClick={() => setAll(true)}>
          Show all {book.chapters.length} chapters
        </Button>
      ) : null}
    </section>
  );
}
