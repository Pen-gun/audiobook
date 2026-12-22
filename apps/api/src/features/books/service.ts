import {
  type BookCard,
  type BookDetail,
  type BookListQuery,
  LENGTH_BUCKETS,
  type Paginated,
  decodeCursor,
  encodeCursor,
} from "@audiobook/shared";
import { Prisma } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";
import { toBookCard, toBookDetail } from "./mappers";

function lengthWhere(length: BookListQuery["length"]): Prisma.BookWhereInput {
  if (length === "short") return { totalDurationSec: { lt: LENGTH_BUCKETS.shortBelowSec } };
  if (length === "long") return { totalDurationSec: { gt: LENGTH_BUCKETS.longAboveSec } };
  if (length === "medium")
    return { totalDurationSec: { gte: LENGTH_BUCKETS.shortBelowSec, lte: LENGTH_BUCKETS.longAboveSec } };
  return {};
}

function filterWhere(query: BookListQuery): Prisma.BookWhereInput {
  return {
    status: "PUBLISHED",
    ...(query.genre ? { genres: { some: { genre: { slug: query.genre } } } } : {}),
    ...(query.language ? { language: query.language } : {}),
    ...lengthWhere(query.length),
  };
}

/** Ids of matching books for a text query, ordered, one extra row to detect a next page. */
async function searchIds(query: BookListQuery & { q: string }, offset: number): Promise<string[]> {
  const { q, limit } = query;
  const conds: Prisma.Sql[] = [
    Prisma.sql`b."status" = 'PUBLISHED'`,
    // `<%` = word_similarity: tolerant of typos in one word of a long title.
    Prisma.sql`(b."searchVector" @@ websearch_to_tsquery('simple', ${q}::text) OR ${q}::text <% b."title")`,
  ];
  if (query.genre)
    conds.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "BookGenre" bg JOIN "Genre" g ON g."id" = bg."genreId" WHERE bg."bookId" = b."id" AND g."slug" = ${query.genre})`,
    );
  if (query.language) conds.push(Prisma.sql`b."language" = ${query.language}`);
  if (query.length === "short") conds.push(Prisma.sql`b."totalDurationSec" < ${LENGTH_BUCKETS.shortBelowSec}`);
  if (query.length === "long") conds.push(Prisma.sql`b."totalDurationSec" > ${LENGTH_BUCKETS.longAboveSec}`);
  if (query.length === "medium")
    conds.push(
      Prisma.sql`b."totalDurationSec" BETWEEN ${LENGTH_BUCKETS.shortBelowSec} AND ${LENGTH_BUCKETS.longAboveSec}`,
    );

  const order =
    query.sort === "top_rated"
      ? Prisma.sql`b."ratingAvg" DESC, b."ratingCount" DESC, b."createdAt" DESC, b."id"`
      : query.sort === "newest"
        ? Prisma.sql`b."createdAt" DESC, b."id"`
        : Prisma.sql`ts_rank(b."searchVector", websearch_to_tsquery('simple', ${q}::text)) DESC, similarity(b."title", ${q}::text) DESC, b."createdAt" DESC, b."id"`;

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT b."id" FROM "Book" b
    WHERE ${Prisma.join(conds, " AND ")}
    ORDER BY ${order}
    LIMIT ${limit + 1} OFFSET ${offset}`;
  return rows.map((r) => r.id);
}

export async function listBooks(query: BookListQuery): Promise<Paginated<BookCard>> {
  const offset = decodeCursor(query.cursor);
  const { limit } = query;

  let ids: string[];
  if (query.q) {
    ids = await searchIds({ ...query, q: query.q }, offset);
  } else {
    const orderBy: Prisma.BookOrderByWithRelationInput[] =
      query.sort === "top_rated"
        ? [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { createdAt: "desc" }, { id: "asc" }]
        : [{ createdAt: "desc" }, { id: "asc" }];
    const rows = await prisma.book.findMany({
      where: filterWhere(query),
      orderBy,
      skip: offset,
      take: limit + 1,
      select: { id: true },
    });
    ids = rows.map((r) => r.id);
  }

  const hasMore = ids.length > limit;
  const pageIds = ids.slice(0, limit);
  const books = await prisma.book.findMany({ where: { id: { in: pageIds } } });
  const byId = new Map(books.map((b) => [b.id, b]));
  const items = pageIds.flatMap((id) => {
    const b = byId.get(id);
    return b ? [toBookCard(b)] : [];
  });
  return { items, nextCursor: hasMore ? encodeCursor(offset + limit) : null };
}

export async function getPublishedBook(slug: string): Promise<BookDetail | null> {
  const book = await prisma.book.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: { genres: { include: { genre: true } }, chapters: { orderBy: { order: "asc" } } },
  });
  return book ? toBookDetail(book) : null;
}
