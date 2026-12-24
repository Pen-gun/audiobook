import type { BookCard } from "@/lib/api-types";

export const SHELVES = ["saved", "in_progress", "finished"] as const;
export type Shelf = (typeof SHELVES)[number];

export const SHELF_PAGE_SIZE = 24;

/**
 * One entry of any shelf. The Saved shelf answers `LibraryItemDto` (no place in the book) and the other two
 * `ProgressItem` (the chapter and position), so those two fields are optional here.
 */
export type ShelfItem = {
  book: BookCard;
  available: boolean;
  chapterId?: string;
  positionSec?: number;
};

/** Every loaded item once, in order: an entry can move between pages while someone scrolls (cursors are offsets). */
export function uniqueItems(pages: readonly { items: readonly ShelfItem[] }[] | undefined): ShelfItem[] {
  const seen = new Map<string, ShelfItem>();
  for (const page of pages ?? []) for (const item of page.items) if (!seen.has(item.book.id)) seen.set(item.book.id, item);
  return [...seen.values()];
}
