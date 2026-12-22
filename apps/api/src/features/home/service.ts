import type { BookCard, ProgressItem } from "@audiobook/shared";
import { toBookCard } from "#src/features/books/mappers";
import { prisma } from "#src/lib/prisma-helper";

const ROW = 12;

export async function continueListening(userId: string | null): Promise<ProgressItem[]> {
  if (!userId) return [];
  const rows = await prisma.progress.findMany({
    where: { userId, completedAt: null, book: { status: "PUBLISHED" } },
    orderBy: { updatedAt: "desc" },
    take: ROW,
    include: { book: true },
  });
  return rows.map((p) => ({
    book: toBookCard(p.book),
    chapterId: p.chapterId,
    positionSec: p.positionSec,
    completedAt: p.completedAt ? p.completedAt.toISOString() : null,
    updatedAt: p.updatedAt.toISOString(),
    available: true,
  }));
}

export async function getHome(userId: string | null): Promise<{
  continueListening: ProgressItem[];
  newReleases: BookCard[];
  topRated: BookCard[];
  genreRows: { genre: { id: string; name: string; slug: string }; books: BookCard[] }[];
}> {
  const published = { status: "PUBLISHED" } as const;
  const [cont, newest, top, genres] = await Promise.all([
    continueListening(userId),
    prisma.book.findMany({ where: published, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: ROW }),
    prisma.book.findMany({
      where: { ...published, ratingCount: { gte: 3 } },
      orderBy: [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { id: "asc" }],
      take: ROW,
    }),
    prisma.genre.findMany({
      where: { books: { some: { book: published } } },
      orderBy: { name: "asc" },
    }),
  ]);
  const genreRows = await Promise.all(
    genres.map(async (g) => {
      const books = await prisma.book.findMany({
        where: { ...published, genres: { some: { genreId: g.id } } },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: ROW,
      });
      return { genre: { id: g.id, name: g.name, slug: g.slug }, books: books.map(toBookCard) };
    }),
  );
  return {
    continueListening: cont,
    newReleases: newest.map(toBookCard),
    topRated: top.map(toBookCard),
    genreRows,
  };
}
