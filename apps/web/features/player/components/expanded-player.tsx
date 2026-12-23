"use client";

import { ChevronDown, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { currentChapter, usePlayer } from "../store";
import {
  PlayerCover,
  PositionTime,
  RemainingTime,
  SeekSlider,
  TransportControls,
} from "./player-controls";

/** Full-height bottom Sheet on phone; 420px right Sheet on desktop. */
export function ExpandedPlayer({ onOpenChapters }: { onOpenChapters: () => void }) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const expanded = usePlayer((s) => s.expanded);
  const setExpanded = usePlayer((s) => s.setExpanded);
  const book = usePlayer((s) => s.book);
  const chapter = usePlayer(currentChapter);
  const index = usePlayer((s) => s.chapterIndex);

  return (
    <Sheet open={expanded} onOpenChange={setExpanded}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        showCloseButton={false}
        className={cn("gap-0 overflow-y-auto", isDesktop ? "w-[420px] sm:max-w-[420px]" : "h-dvh")}
      >
        <SheetTitle className="sr-only">Player</SheetTitle>
        <SheetDescription className="sr-only">Playback controls for the current book.</SheetDescription>

        <div className="flex items-center justify-between px-2 pt-2">
          <Button type="button" variant="ghost" size="icon-md" aria-label="Close full player" onClick={() => setExpanded(false)}>
            <ChevronDown aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="md" onClick={onOpenChapters}>
            <ListOrdered aria-hidden />
            Chapters
          </Button>
        </div>

        <div className="flex flex-1 flex-col items-center gap-6 px-6 pb-8">
          <PlayerCover className="aspect-square w-[min(80vw,320px)] shadow-card" />
          <div className="w-full">
            <h2 className="text-h2 font-serif">{book?.title}</h2>
            <p className="text-small text-muted-foreground">{book?.authorName}</p>
            <p className="text-small">
              Chapter {index + 1} · {chapter?.title}
            </p>
          </div>
          <div className="w-full">
            <SeekSlider />
            <div className="flex justify-between">
              <PositionTime />
              <RemainingTime />
            </div>
          </div>
          <TransportControls large />
          {/* Slot: tools row with speed, sleep timer and bookmark (S6 tasks 5 and 6). */}
        </div>
      </SheetContent>
    </Sheet>
  );
}
