"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { BookTile } from "@/components/book/book-tile";
import { Button } from "@/components/ui/button";
import { usePlayBook } from "@/features/player/api/use-play-book";
import { useToggleSaved } from "../api/use-toggle-saved";
import type { Shelf, ShelfItem } from "../shelves";

/** A book that was archived or unpublished: not a link, no play, the cover faded. Its text still reads as a tile. */
function UnavailableTile({ item }: { item: ShelfItem }) {
  const { book } = item;
  return (
    <div className="w-full">
      <div className="relative aspect-square overflow-hidden rounded-sm bg-muted opacity-40 grayscale">
        {book.coverUrl ? (
          <Image src={book.coverUrl} alt="" fill sizes="(min-width:1280px) 176px, (min-width:768px) 152px, 128px" className="object-cover" />
        ) : (
          <div data-testid="cover-fallback" aria-hidden className="flex size-full flex-col justify-between gap-2 p-3">
            <span className="text-h3 line-clamp-3 font-serif break-words">{book.title}</span>
          </div>
        )}
      </div>
      <p className="text-small mt-2 line-clamp-2 font-medium break-words text-muted-foreground">{book.title}</p>
      <p className="text-small line-clamp-1 text-muted-foreground">{book.authorName}</p>
      <p className="text-caption text-muted-foreground">No longer available</p>
    </div>
  );
}

/**
 * One tile of a shelf. Saved books can be removed (with Undo); In progress resumes where the listener stopped;
 * Finished listens again from chapter 1.
 */
export function LibraryTile({ item, shelf }: { item: ShelfItem; shelf: Shelf }) {
  const { book } = item;
  const { playBook, pendingSlug } = usePlayBook();
  // The tile is gone as soon as Remove is pressed, so the toast and its Undo belong to the mutation.
  const undo = useRef<() => void>(() => {});
  const toggle = useToggleSaved(book.id, {
    onRemoved: () => toast("Removed from your library.", { action: { label: "Undo", onClick: () => undo.current() } }),
  });
  const { mutate } = toggle;
  useEffect(() => {
    undo.current = () => mutate(true);
  }, [mutate]);

  const remove =
    shelf === "saved" ? (
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto px-0 py-1 text-muted-foreground"
        aria-label={`Remove ${book.title} from library`}
        onClick={() => toggle.mutate(false)}
      >
        Remove
      </Button>
    ) : null;

  if (!item.available) {
    return (
      <div>
        <UnavailableTile item={item} />
        {remove}
      </div>
    );
  }

  const label =
    shelf === "in_progress" ? `Resume ${book.title}` : shelf === "finished" ? `Listen again ${book.title}` : undefined;
  const resume =
    shelf === "in_progress" && item.chapterId !== undefined && item.positionSec !== undefined
      ? { chapterId: item.chapterId, positionSec: item.positionSec }
      : undefined;

  return (
    <div>
      <BookTile
        size="grid"
        book={book}
        playLabel={label}
        playLoading={pendingSlug === book.slug}
        onPlay={() => void (resume ? playBook({ slug: book.slug }, resume) : playBook({ slug: book.slug }))}
      />
      {remove}
    </div>
  );
}
