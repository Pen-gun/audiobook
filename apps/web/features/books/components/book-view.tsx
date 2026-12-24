"use client";

import { Container } from "@/components/container";
import { SectionError } from "@/components/states/section-error";
import { Skeleton } from "@/components/ui/skeleton";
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
  const query = useBook(slug);
  const book = query.data;
  // The server page seeds the cache, but a change of user purges it: then the book is fetched again.
  if (!book) {
    return (
      <Container className="pt-8 pb-16 lg:pt-12" aria-busy={!query.isError || undefined}>
        {query.isError ? (
          <SectionError message="We couldn't load this book." onRetry={() => void query.refetch()} />
        ) : (
          <div aria-hidden className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
            <Skeleton className="mx-auto aspect-square w-60 lg:col-span-4 lg:mx-0 lg:w-full lg:max-w-[360px]" />
            <div className="flex flex-col gap-3 lg:col-span-8">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-12 w-64" />
            </div>
          </div>
        )}
      </Container>
    );
  }

  return (
    <Container className="pt-8 pb-16 lg:pt-12">
      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-12">
        <BookHero
          book={book}
          actions={
            <div className="mt-2 flex min-w-0 flex-col gap-3 md:flex-row md:items-start">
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
