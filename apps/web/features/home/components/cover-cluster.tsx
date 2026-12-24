import type { BookCard } from "@audiobook/shared";
import Image from "next/image";
import Link from "next/link";

export type CoverBook = BookCard & { coverUrl: string };

const CLUSTER_SIZE = 4;

/** The first four books of `books` that have a cover, or none when there are fewer than four. */
export function heroCovers(books: BookCard[]): CoverBook[] {
  const withCover = books.filter((book): book is CoverBook => book.coverUrl !== null);
  return withCover.length >= CLUSTER_SIZE ? withCover.slice(0, CLUSTER_SIZE) : [];
}

/**
 * Four covers beside the hero text: a 2x2 grid from lg, a sideways row of 96px covers below it on phones.
 * These are likely the LCP element, so every image is preloaded and real `sizes`.
 */
export function CoverCluster({ books }: { books: CoverBook[] }) {
  return (
    <ul
      role="list"
      data-testid="cover-cluster"
      className="-mx-4 -mt-1 flex gap-4 overflow-x-auto px-4 pt-1 pb-2 [scrollbar-width:none] md:-mx-1 md:px-1 lg:mx-0 lg:mt-0 lg:grid lg:w-fit lg:grid-cols-2 lg:overflow-visible lg:p-0"
    >
      {books.map((book) => (
        <li key={book.id} className="shrink-0">
          <Link
            href={`/books/${book.slug}`}
            aria-label={`${book.title} by ${book.authorName}`}
            className="relative block size-24 overflow-hidden rounded-sm bg-placeholder md:size-32 lg:size-55 lg:shadow-cover"
          >
            <Image
              src={book.coverUrl}
              alt=""
              fill
              preload
              sizes="(min-width:1024px) 220px, (min-width:768px) 128px, 96px"
              className="object-cover"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
