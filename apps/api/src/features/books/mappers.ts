import type { BookCard, BookDetail } from "@audiobook/shared";
import type { Book, BookGenre, Chapter, Genre } from "#generated/prisma/client";
import { publicCoverUrl } from "#src/lib/storage";

export type BookCardRow = Pick<
  Book,
  | "id"
  | "slug"
  | "title"
  | "authorName"
  | "narrator"
  | "coverKey"
  | "totalDurationSec"
  | "ratingAvg"
  | "ratingCount"
  | "accessLevel"
>;

export type BookDetailRow = BookCardRow &
  Pick<Book, "description" | "language" | "publishedYear"> & {
    genres: (BookGenre & { genre: Genre })[];
    chapters: Chapter[];
  };

export function toBookCard(book: BookCardRow): BookCard {
  return {
    id: book.id,
    slug: book.slug,
    title: book.title,
    authorName: book.authorName,
    narrator: book.narrator,
    coverUrl: publicCoverUrl(book.coverKey),
    totalDurationSec: book.totalDurationSec,
    ratingAvg: book.ratingAvg,
    ratingCount: book.ratingCount,
    accessLevel: book.accessLevel,
  };
}

/** Explicit mapping: audioKey / externalAudioUrl must never reach clients. */
export function toBookDetail(book: BookDetailRow): BookDetail {
  return {
    ...toBookCard(book),
    description: book.description,
    language: book.language,
    publishedYear: book.publishedYear,
    genres: book.genres
      .map((g) => ({ id: g.genre.id, name: g.genre.name, slug: g.genre.slug }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    chapters: [...book.chapters]
      .sort((a, b) => a.order - b.order)
      .map((c) => ({ id: c.id, title: c.title, order: c.order, durationSec: c.durationSec })),
  };
}
