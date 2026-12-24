"use client";

import { Container } from "@/components/container";
import { ReviewsSection } from "@/features/reviews/components/reviews-section";
import { BookmarkList } from "@/features/bookmarks/components/bookmark-list";
import { useBook } from "../api/use-book";
import { AboutBook } from "./about-book";
import { BookHero } from "./book-hero";
import { ChapterList } from "./chapter-list";
import { LibraryToggle } from "./library-toggle";
import { PrimaryAction } from "./primary-action";

/** The book page: a hero, then sections that line up with the details column (the left 4 columns stay empty). */
export function BookView({ slug }: { slug: string }) {
  const { data: book } = useBook(slug);
  // The server page seeded the cache, so the book is there on the first render.
  if (!book) return null;

  return (
    <Container className="pt-8 pb-16 lg:pt-12">
      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <BookHero
          book={book}
          actions={
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start">
              <PrimaryAction book={book} />
              <LibraryToggle bookId={book.id} />
            </div>
          }
        />
        <div className="flex min-w-0 flex-col gap-12 lg:col-span-8 lg:col-start-5 lg:gap-16">
          <AboutBook description={book.description} />
          <ChapterList book={book} />
          <BookmarkList book={book} />
          <ReviewsSection book={book} />
        </div>
      </div>
    </Container>
  );
}
