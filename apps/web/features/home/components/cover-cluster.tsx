import type { BookCard } from "@audiobook/shared";
import Image from "next/image";
import Link from "next/link";

/**
 * Four covers beside the hero text: a 2x2 grid from lg, a sideways row of 96px covers below it on phones.
 * These are likely the LCP element, so every image has priority and real `sizes`.
 */
export function CoverCluster({ books }: { books: BookCard[] }) {
  return (
    <ul
      role="list"
      data-testid="cover-cluster"
      className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:-mx-6 md:px-6 lg:mx-0 lg:grid lg:w-fit lg:grid-cols-2 lg:overflow-visible lg:p-0"
    >
      {books.map((book) => (
        <li key={book.id} className="shrink-0">
          <Link
            href={`/books/${book.slug}`}
            aria-label={`${book.title} by ${book.authorName}`}
            className="relative block size-24 overflow-hidden rounded-sm bg-muted shadow-cover md:size-32 lg:size-55"
          >
            <Image
              src={book.coverUrl as string}
              alt=""
              fill
              priority
              sizes="(min-width:1024px) 220px, (min-width:768px) 128px, 96px"
              className="object-cover"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
