"use client";

import { ChevronUp, ListOrdered, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { closePlayer } from "../hooks/use-progress-sync";
import { usePlayer } from "../store";
import { BookmarkButton } from "./bookmark-button";
import {
  BookTitle,
  ChapterLine,
  PlayerCover,
  PositionTime,
  SeekSlider,
  TotalTime,
  TransportControls,
} from "./player-controls";
import { SleepMenu } from "./sleep-menu";
import { SpeedMenu } from "./speed-menu";
import { VolumeControl } from "./volume-control";

/**
 * Desktop bar (md and up): 80px, fixed to the bottom. The right column takes the width it needs and the
 * centre gives way, so controls never overlap. Speed and sleep show from lg and volume from xl; below
 * that they are in the expanded player.
 * `right-scroll-bar-position` is react-remove-scroll's class for fixed elements: when a sheet or dialog locks
 * the page and its scrollbar goes, the bar keeps its width.
 */
export function PlayerBar({ onOpenChapters }: { onOpenChapters: () => void }) {
  const setExpanded = usePlayer((s) => s.setExpanded);
  return (
    <div
      role="region"
      aria-label="Audio player"
      className="right-scroll-bar-position fixed inset-x-0 bottom-0 z-40 grid h-20 grid-cols-[minmax(240px,1fr)_minmax(0,560px)_auto] items-center gap-4 border-t bg-card px-4"
    >
      <div className="flex min-w-0 items-center gap-3">
        <PlayerCover className="size-12" />
        <div className="min-w-0">
          <BookTitle />
          <ChapterLine />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <TransportControls />
        <div className="flex items-center gap-2">
          <PositionTime className="w-12 text-right" />
          <SeekSlider />
          <TotalTime className="w-12" />
        </div>
      </div>

      <div className="flex items-center justify-end gap-1">
        <div className="hidden items-center gap-1 lg:flex">
          <SpeedMenu />
          <SleepMenu />
        </div>
        <BookmarkButton />
        <VolumeControl className="hidden xl:flex" />
        <Button type="button" variant="ghost" size="icon-md" aria-label="Chapters" onClick={onOpenChapters}>
          <ListOrdered aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-md" aria-label="Open player" onClick={() => setExpanded(true)}>
          <ChevronUp aria-hidden />
        </Button>
        <Button type="button" variant="ghost" size="icon-md" aria-label="Close player" onClick={closePlayer}>
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
