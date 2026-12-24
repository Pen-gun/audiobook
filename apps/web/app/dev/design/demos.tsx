"use client";

import { useState } from "react";
import { toast } from "sonner";

import { BookRow } from "@/components/book/book-row";
import { BookTile, BookTileSkeleton } from "@/components/book/book-tile";
import { PlayButton } from "@/components/book/play-button";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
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
  return (
    <div className="flex flex-wrap gap-2">
      {genres.map((genre) => (
        <Chip key={genre} defaultPressed={genre === "History"}>
          {genre}
        </Chip>
      ))}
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
      <BookRow title="Two-line titles" headingId="row-two-line">
        {sampleBooks.slice(0, 2).map((book) => (
          <BookTile key={book.id} book={{ ...book, title: "A title long enough to wrap onto two lines" }} />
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
