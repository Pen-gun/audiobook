"use client";

import { ChevronDown, ListOrdered, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { closePlayer } from "../hooks/use-progress-sync";
import { currentChapter, usePlayer } from "../store";
import { BookmarkButton } from "./bookmark-button";
import {
  PlayerCover,
  PositionTime,
  RemainingTime,
  SeekSlider,
  TransportControls,
} from "./player-controls";
import { SleepMenu } from "./sleep-menu";
import { SpeedMenu } from "./speed-menu";
import { VolumeControl } from "./volume-control";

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
        data-player-surface=""
        className={cn("gap-0 overflow-y-auto", isDesktop ? "w-[420px] sm:max-w-[420px]" : "h-dvh")}
      >
        <SheetTitle className="sr-only">Player</SheetTitle>
        <SheetDescription className="sr-only">Playback controls for the current book.</SheetDescription>

        <div className="flex items-center justify-between px-2 pt-2">
          <Button type="button" variant="ghost" size="icon-md" aria-label="Close full player" onClick={() => setExpanded(false)}>
            <ChevronDown aria-hidden />
          </Button>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="md" onClick={onOpenChapters}>
              <ListOrdered aria-hidden />
              Chapters
            </Button>
            {/* The only way to close the player on a phone: the mini-bar has no room for it. */}
            <Button type="button" variant="ghost" size="icon-md" aria-label="Close player" onClick={closePlayer}>
              <X aria-hidden />
            </Button>
          </div>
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
          <div className="flex items-center justify-center gap-2">
            <SpeedMenu />
            <SleepMenu />
            <BookmarkButton />
          </div>
          {/* The narrower desktop bars have no room for it. Phones have volume keys. */}
          {isDesktop ? <VolumeControl /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
