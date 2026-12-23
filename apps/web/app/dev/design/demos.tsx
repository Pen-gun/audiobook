"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { BookRow } from "@/components/book/book-row";
import { BookTile, BookTileSkeleton } from "@/components/book/book-tile";
import { PlayButton } from "@/components/book/play-button";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { sampleBooks, sampleProgress } from "./sample-books";

export function PlayButtons() {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-4">
      {(["lg", "md", "sm"] as const).map((size) => (
        <PlayButton
          key={size}
          size={size}
          playing={playing}
          label="Play sample"
          onClick={() => setPlaying((p) => !p)}
        />
      ))}
      <PlayButton size="md" playing={false} loading label="Play sample" onClick={() => {}} />
    </div>
  );
}

const genres = ["Fiction", "History", "Poetry"];

export function Chips() {
  const [selected, setSelected] = useState<string[]>(["History"]);
  return (
    <div className="flex flex-wrap gap-2">
      {genres.map((genre) => {
        const on = selected.includes(genre);
        return (
          <button
            key={genre}
            type="button"
            aria-pressed={on}
            onClick={() => setSelected((s) => (on ? s.filter((g) => g !== genre) : [...s, genre]))}
            className={cn(
              "text-small inline-flex h-8 items-center gap-1.5 rounded-full border px-3 transition-colors duration-fast ease-standard pointer-coarse:min-h-11",
              on
                ? "border-transparent bg-accent text-accent-foreground"
                : "border-border text-foreground hover:bg-muted",
            )}
          >
            {on ? <Check className="size-4" aria-hidden /> : null}
            {genre}
          </button>
        );
      })}
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs defaultValue="saved">
      <TabsList aria-label="Library">
        <TabsTrigger value="saved">Saved</TabsTrigger>
        <TabsTrigger value="progress">In progress</TabsTrigger>
        <TabsTrigger value="finished">Finished</TabsTrigger>
      </TabsList>
      <TabsContent value="saved" className="text-small text-muted-foreground">
        Saved books appear here.
      </TabsContent>
      <TabsContent value="progress" className="text-small text-muted-foreground">
        Books you have started appear here.
      </TabsContent>
      <TabsContent value="finished" className="text-small text-muted-foreground">
        Books you have finished appear here.
      </TabsContent>
    </Tabs>
  );
}

export function Overlays() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="secondary">Open dialog</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove from library?</DialogTitle>
            <DialogDescription>You can add it back at any time.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive">Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary">Open sheet</Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Chapters</SheetTitle>
            <SheetDescription>A sheet slides in from the side.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost">Hover or focus me</Button>
        </TooltipTrigger>
        <TooltipContent>Tooltip text</TooltipContent>
      </Tooltip>
      <Button variant="secondary" onClick={() => toast("Added to your library")}>
        Show toast
      </Button>
      <Button variant="secondary" onClick={() => toast.error("Couldn't save your progress")}>
        Show error toast
      </Button>
    </div>
  );
}

export function Rows() {
  return (
    <div className="flex flex-col gap-8">
      <BookRow title="New releases" href="/dev/design" headingId="row-new">
        {sampleBooks.slice(0, 6).map((book, i) => (
          <BookTile
            key={book.id}
            book={book}
            progress={sampleProgress[i]}
            onPlay={() => toast(`Play ${book.title}`)}
          />
        ))}
      </BookRow>
      <BookRow title="Edge cases" headingId="row-edge">
        {sampleBooks.slice(6).map((book, i) => (
          <BookTile key={book.id} book={book} progress={sampleProgress[6 + i]} />
        ))}
      </BookRow>
      <BookRow title="Loading" headingId="row-loading">
        {Array.from({ length: 6 }, (_, i) => (
          <BookTileSkeleton key={i} />
        ))}
      </BookRow>
    </div>
  );
}

export function ErrorSample() {
  return <SectionError message="We couldn't load this row." onRetry={() => toast("Retrying")} />;
}
