import type { BookCard } from "@audiobook/shared";
import type { ComponentProps, ReactNode } from "react";
import { BookTile, BookTileSkeleton } from "@/components/book/book-tile";
import { cn } from "@/lib/utils";

const SKELETONS = 12;

const plainTile = (book: BookCard) => <BookTile size="grid" book={book} />;

/** The books of every loaded page, each once: a book can move between pages while someone scrolls. */
export function uniqueBooks(pages: readonly { items: readonly BookCard[] }[] | undefined): BookCard[] {
  const seen = new Map<string, BookCard>();
  for (const page of pages ?? []) for (const book of page.items) if (!seen.has(book.id)) seen.set(book.id, book);
  return [...seen.values()];
}

/**
 * The responsive tile grid: 2 columns on a phone, 3 from md, 4 from lg, 6 from xl. While `loading` it shows 12
 * skeleton tiles of the same size, so the grid does not jump when the books arrive. Other props (`aria-label`,
 * `aria-busy`, `className`) go to the list.
 */
export function ResultsGrid({
  items,
  renderTile = plainTile,
  loading,
  className,
  ...props
}: {
  items: BookCard[];
  renderTile?: (book: BookCard) => ReactNode;
  loading: boolean;
} & Omit<ComponentProps<"ul">, "children">) {
  return (
    <ul
      role="list"
      className={cn("grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4 xl:grid-cols-6", className)}
      {...props}
    >
      {loading
        ? Array.from({ length: SKELETONS }, (_, i) => (
            <li key={i}>
              <BookTileSkeleton size="grid" />
            </li>
          ))
        : items.map((book) => <li key={book.id}>{renderTile(book)}</li>)}
    </ul>
  );
}
