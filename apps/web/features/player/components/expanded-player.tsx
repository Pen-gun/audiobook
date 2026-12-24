"use client";

import { ChevronDown, ChevronRight, ListOrdered, X } from "lucide-react";
import { CoverBackdrop } from "@/components/book/cover-backdrop";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { closePlayer } from "../hooks/use-progress-sync";
import { useReturnFocus } from "../hooks/use-return-focus";
import { currentChapter, usePlayer, wantsPlayback } from "../store";
import { BookmarkButton } from "./bookmark-button";
import {
  PlayerCover,
  PositionTime,
  RemainingTime,
  RetryButton,
  SeekSlider,
  TransportControls,
} from "./player-controls";
import { SleepMenu } from "./sleep-menu";
import { SpeedMenu } from "./speed-menu";
import { VolumeControl } from "./volume-control";

/**
 * The full-screen player, on the colour of the book's cover. One column on phones; from md the cover is on the left
 * and everything else on the right. Only the middle scrolls: the backdrop and the two close buttons stay put.
 */
export function ExpandedPlayer({ onOpenChapters }: { onOpenChapters: () => void }) {
  const expanded = usePlayer((s) => s.expanded);
  const setExpanded = usePlayer((s) => s.setExpanded);
  const book = usePlayer((s) => s.book);
  const playing = usePlayer(wantsPlayback);
  const failed = usePlayer((s) => s.status === "error");
  const returnFocus = useReturnFocus();

  if (!book) return null;
  return (
    <Sheet open={expanded} onOpenChange={setExpanded}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        data-player-surface=""
        className="cover-surface isolate h-dvh w-full max-w-none gap-0 border-0"
        {...returnFocus}
      >
        <CoverBackdrop book={book} />
        <SheetTitle className="sr-only">Player</SheetTitle>
        <SheetDescription className="sr-only">Playback controls for the current book.</SheetDescription>

        <div className="flex shrink-0 items-center justify-between px-2 pt-2 md:px-4 md:pt-4">
          <Button type="button" variant="ghost" size="icon-lg" aria-label="Close full player" onClick={() => setExpanded(false)}>
            <ChevronDown aria-hidden className="size-6" />
          </Button>
          {/* The only way to close the player on a phone: the mini-bar has no room for it. */}
          <Button type="button" variant="ghost" size="icon-lg" aria-label="Close player" onClick={closePlayer}>
            <X aria-hidden className="size-5" />
          </Button>
        </div>

        <div data-testid="player-scroll" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full max-w-[1088px] flex-col items-center justify-center gap-6 px-4 pt-2 pb-6 md:grid md:grid-cols-[5fr_6fr] md:gap-10 md:px-6 md:pb-10 lg:gap-16">
            {/* Smaller on short screens, so that the controls need less scrolling. */}
            <div
              data-testid="player-cover"
              data-playing={playing}
              className="w-[clamp(10rem,38dvh,min(80vw,22rem))] scale-95 transition-transform duration-slow ease-standard data-[playing=true]:scale-100 md:w-[min(100%,max(12rem,64dvh))] md:max-w-[420px] md:justify-self-center"
            >
              <PlayerCover size="large" className="shadow-cover" />
            </div>

            <div className="flex w-full max-w-md min-w-0 flex-col gap-5 md:max-w-none md:gap-7">
              <div className="text-center md:text-left">
                <h2 className="text-h2 line-clamp-3 text-balance break-words lg:text-h1">{book.title}</h2>
                <p className="text-body mt-1 truncate text-muted-foreground md:mt-2">{book.authorName}</p>
              </div>
              <div>
                <SeekSlider />
                <div className="relative flex justify-between">
                  <PositionTime />
                  {/* Between the times, so nothing moves when a chapter fails. */}
                  {failed ? <RetryButton className="absolute top-1/2 left-1/2 h-11 -translate-1/2 text-small" /> : null}
                  <RemainingTime />
                </div>
              </div>
              <TransportControls large />
              <div className="flex items-center justify-center gap-2 md:justify-between md:gap-0">
                <div className="flex items-center gap-2 md:-ml-4 md:gap-1">
                  <SpeedMenu />
                  <SleepMenu />
                  <BookmarkButton />
                </div>
                {/* The narrower desktop bars have no room for it. Phones have volume keys. */}
                <VolumeControl className="hidden md:flex" />
              </div>
              <ChaptersButton onClick={onOpenChapters} />
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ChaptersButton({ onClick }: { onClick: () => void }) {
  const chapter = usePlayer(currentChapter);
  const index = usePlayer((s) => s.chapterIndex);
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      className="h-auto w-full justify-start gap-3 rounded-lg bg-muted px-4 py-3 text-left hover:bg-foreground/12"
    >
      <ListOrdered aria-hidden className="size-5" />
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-muted-foreground">Chapters</span>{" "}
        <span className="block truncate text-small font-medium">
          {index + 1}. {chapter?.title}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
    </Button>
  );
}
