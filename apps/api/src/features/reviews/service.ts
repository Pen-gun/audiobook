import { type Paginated, type UpsertReviewBody, decodeCursor, encodeCursor } from "@audiobook/shared";
import type { Prisma } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";

type Tx = Prisma.TransactionClient;

export type ReviewDto = {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; image: string | null };
};

/** Serialises rating writes per book: take this first in every review transaction. */
async function lockBook(tx: Tx, bookId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
}

/** Recomputes Book.ratingAvg (2 dp) / ratingCount from reviews. Call inside the write's transaction. */
export async function recomputeRating(tx: Tx, bookId: string): Promise<void> {
  const agg = await tx.review.aggregate({
    where: { bookId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const avg = agg._avg.rating ?? 0;
  await tx.book.update({
    where: { id: bookId },
    data: { ratingAvg: Math.round(avg * 100) / 100, ratingCount: agg._count._all },
  });
}

async function isPublished(bookId: string): Promise<boolean> {
  const book = await prisma.book.findUnique({ where: { id: bookId }, select: { status: true } });
  return book?.status === "PUBLISHED";
}

const userSelect = { select: { id: true, name: true, image: true } } as const;

function toDto(r: {
  id: string;
  rating: number;
  body: string | null;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; image: string | null };
}): ReviewDto {
  return {
    id: r.id,
    rating: r.rating,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    user: r.user,
  };
}

/** Returns null when the book isn't published (or doesn't exist). */
export async function upsertReview(userId: string, bookId: string, input: UpsertReviewBody) {
  if (!(await isPublished(bookId))) return null;
  const body = input.body ?? null;
  return prisma.$transaction(async (tx) => {
    await lockBook(tx, bookId);
    const review = await tx.review.upsert({
      where: { userId_bookId: { userId, bookId } },
      update: { rating: input.rating, body },
      create: { userId, bookId, rating: input.rating, body },
      include: { user: userSelect },
    });
    await recomputeRating(tx, bookId);
    return toDto(review);
  });
}

/** Returns false when the user has no review of this book. */
export async function deleteOwnReview(userId: string, bookId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await lockBook(tx, bookId);
    const { count } = await tx.review.deleteMany({ where: { userId, bookId } });
    if (count === 0) return false;
    await recomputeRating(tx, bookId);
    return true;
  });
}

/** Returns false when the review doesn't exist. */
export async function deleteReviewById(reviewId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const review = await tx.review.findUnique({ where: { id: reviewId }, select: { bookId: true } });
    if (!review) return false;
    await lockBook(tx, review.bookId);
    const { count } = await tx.review.deleteMany({ where: { id: reviewId } });
    if (count === 0) return false;
    await recomputeRating(tx, review.bookId);
    return true;
  });
}

export async function getMyReview(userId: string, bookId: string): Promise<ReviewDto | null> {
  const r = await prisma.review.findUnique({
    where: { userId_bookId: { userId, bookId } },
    include: { user: userSelect },
  });
  return r ? toDto(r) : null;
}

/** Returns null when the book isn't published (or doesn't exist). */
export async function listReviews(
  bookId: string,
  page: { cursor?: string; limit: number },
): Promise<Paginated<ReviewDto> | null> {
  if (!(await isPublished(bookId))) return null;
  const offset = decodeCursor(page.cursor);
  const rows = await prisma.review.findMany({
    where: { bookId },
    include: { user: userSelect },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: page.limit + 1,
  });
  const hasMore = rows.length > page.limit;
  return {
    items: rows.slice(0, page.limit).map(toDto),
    nextCursor: hasMore ? encodeCursor(offset + page.limit) : null,
  };
}
