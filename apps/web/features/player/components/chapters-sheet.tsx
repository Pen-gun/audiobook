"use client";

import type { ChapterPublic } from "@audiobook/shared";
import { Play } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatClock } from "@/lib/format";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { useReturnFocus } from "../hooks/use-return-focus";
import { usePlayer } from "../store";

const UNKNOWN = "--:--";
const EMPTY: ChapterPublic[] = [];

/** Chapter list: a right Sheet on desktop, a bottom Sheet on phone. */
export function ChaptersSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const chapters = usePlayer((s) => s.book?.chapters ?? EMPTY);
  const current = usePlayer((s) => s.chapterIndex);
  const goToChapter = usePlayer((s) => s.goToChapter);
  const returnFocus = useReturnFocus();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        className={cn("gap-0", isDesktop ? "w-[420px] sm:max-w-[420px]" : "max-h-[85dvh]")}
        {...returnFocus}
      >
        <SheetHeader>
          <SheetTitle>Chapters</SheetTitle>
          <SheetDescription className="sr-only">Pick a chapter to jump to it.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <ul className="pb-4">
            {chapters.map((chapter, i) => {
              const isCurrent = i === current;
              return (
                <li key={chapter.id}>
                  <button
                    type="button"
                    aria-current={isCurrent ? "true" : undefined}
                    onClick={() => {
                      goToChapter(i);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 border-l-2 border-transparent px-4 py-2 text-left text-small hover:bg-muted",
                      isCurrent && "border-primary bg-accent",
                    )}
                  >
                    <span className="w-6 shrink-0 text-right text-caption tabular-nums text-muted-foreground">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{chapter.title}</span>
                    {isCurrent ? <Play className="size-3.5 shrink-0 text-primary" fill="currentColor" aria-hidden /> : null}
                    <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                      {chapter.durationSec > 0 ? formatClock(chapter.durationSec) : UNKNOWN}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
