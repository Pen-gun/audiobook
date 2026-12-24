import type { BookCard } from "@audiobook/shared";
import Link from "next/link";
import { BookRow, ROW_LIST_CLASS } from "@/components/book/book-row";
import { BookTile, BookTileSkeleton } from "@/components/book/book-tile";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Can } from "@/features/access-control/components/can";
import type { HomeData } from "@/lib/api-types";

export type Start = { chapterId: string; positionSec: number };

/** What the rows need to start playback; the view owns the single `usePlayBook`. */
export type PlayControl = {
  press(slug: string, rowId: string, start?: Start): void;
  /** True for the one tile that was pressed, even when the same book sits in another row. */
  isLoading(slug: string, rowId: string): boolean;
};

type RowSpec = { id: string; title: string; href: string; items: { book: BookCard; start?: Start }[] };

function rowSpecs(data: HomeData, variant: "landing" | "home"): RowSpec[] {
  const plain = (books: BookCard[]) => books.map((book) => ({ book }));
  const rows: RowSpec[] = [
    {
      id: "continue-listening",
      title: "Continue listening",
      href: "/library?tab=in_progress",
      items:
        variant === "home"
          ? data.continueListening.map(({ book, chapterId, positionSec }) => ({ book, start: { chapterId, positionSec } }))
          : [],
    },
    { id: "new-releases", title: "New releases", href: "/browse?sort=newest", items: plain(data.newReleases) },
    { id: "top-rated", title: "Top rated", href: "/browse?sort=top_rated", items: plain(data.topRated) },
    ...data.genreRows.map(({ genre, books }) => ({
      id: `genre-${genre.slug}`,
      title: genre.name,
      href: `/browse?genre=${genre.slug}`,
      items: plain(books),
    })),
  ];
  return rows.filter((row) => row.items.length > 0);
}

export function CatalogueRows({
  data,
  variant,
  play,
}: {
  data: HomeData;
  variant: "landing" | "home";
  play: PlayControl;
}) {
  const rows = rowSpecs(data, variant);
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No books yet"
        body="Books will appear here as soon as they're published."
        action={
          variant === "home" ? (
            <Can anyOf={["book:create"]}>
              <Button asChild>
                <Link href="/admin/books/new">Add a book</Link>
              </Button>
            </Can>
          ) : undefined
        }
      />
    );
  }
  return (
    <div className="space-y-12 lg:space-y-16">
      {rows.map((row) => (
        <BookRow key={row.id} headingId={row.id} title={row.title} href={row.href}>
          {row.items.map(({ book, start }) => (
            <BookTile
              key={book.id}
              book={book}
              playLabel={start ? `Resume ${book.title}` : undefined}
              playLoading={play.isLoading(book.slug, row.id)}
              onPlay={() => play.press(book.slug, row.id, start)}
            />
          ))}
        </BookRow>
      ))}
    </div>
  );
}

/** Three rows of six tiles, with the row titles as 160px bars: the heading line keeps the real row's height. */
export function CatalogueSkeleton() {
  return (
    <div className="space-y-12 lg:space-y-16">
      {[0, 1, 2].map((row) => (
        <div key={row} data-testid="row-skeleton" aria-hidden>
          <div className="text-h2 mb-3 flex items-center">
            <div className="h-[1em] w-40 rounded-sm bg-placeholder motion-safe:animate-pulse motion-safe:[animation-duration:1.5s]" />
          </div>
          <ul role="list" className={ROW_LIST_CLASS}>
            {[0, 1, 2, 3, 4, 5].map((tile) => (
              <li key={tile} className="shrink-0 snap-start">
                <BookTileSkeleton />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
