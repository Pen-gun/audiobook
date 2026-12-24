"use client";

import type { BookCard } from "@audiobook/shared";
import { BookRow } from "@/components/book/book-row";
import { BookTile } from "@/components/book/book-tile";
import { Container } from "@/components/container";
import { SectionError } from "@/components/states/section-error";
import type { Me } from "@/lib/api-types";
import { useHome } from "../api/use-home";

function Row({ id, title, href, books }: { id: string; title: string; href: string; books: BookCard[] }) {
  if (books.length === 0) return null;
  return (
    <BookRow headingId={id} title={title} href={href}>
      {books.map((book) => (
        <BookTile key={book.id} book={book} />
      ))}
    </BookRow>
  );
}

// Task 2 replaces this with the landing hero, the home rows and their remaining states.
export function HomeView({ me }: { me: Me | null }) {
  const home = useHome();
  const first = me?.user.name.trim().split(/\s+/)[0];
  const h1 = me ? (first ? `Welcome back, ${first}` : "Welcome back") : "Great books, read aloud.";

  return (
    <Container className="space-y-12 py-12">
      <h1 className="text-h1">{h1}</h1>
      {home.data ? (
        <>
          <Row
            id="continue-listening"
            title="Continue listening"
            href="/library?tab=in_progress"
            books={home.data.continueListening.map((item) => item.book)}
          />
          <Row id="new-releases" title="New releases" href="/browse?sort=newest" books={home.data.newReleases} />
          <Row id="top-rated" title="Top rated" href="/browse?sort=top_rated" books={home.data.topRated} />
          {home.data.genreRows.map(({ genre, books }) => (
            <Row key={genre.id} id={`genre-${genre.slug}`} title={genre.name} href={`/browse?genre=${genre.slug}`} books={books} />
          ))}
        </>
      ) : home.isError ? (
        <SectionError message="We couldn't load books." onRetry={() => void home.refetch()} />
      ) : null}
    </Container>
  );
}
