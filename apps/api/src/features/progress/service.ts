import { type Paginated, type ProgressItem, type ProgressRow, decodeCursor, encodeCursor } from "@audiobook/shared";
import type { Progress as ProgressDbRow } from "#generated/prisma/client";
import { toBookCard } from "#src/features/books/mappers";
import { prisma } from "#src/lib/prisma-helper";

const COMPLETE_WITHIN_SEC = 30;
const COMPLETE_WITHIN_FRACTION = 0.1;

export function toProgressRow(p: ProgressDbRow): ProgressRow {
  return {
    id: p.id,
    userId: p.userId,
    bookId: p.bookId,
    chapterId: p.chapterId,
    positionSec: p.positionSec,
    completedAt: p.completedAt ? p.completedAt.toISOString() : null,
    updatedAt: p.updatedAt.toISOString(),
  };
}

export type UpsertProgressResult =
  | { ok: true; progress: ProgressRow }
  | { ok: false; code: "BOOK_UNAVAILABLE" | "CHAPTER_NOT_IN_BOOK" };

export async function upsertProgress(
  userId: string,
  bookId: string,
  input: { chapterId: string; positionSec: number },
): Promise<UpsertProgressResult> {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: { status: true, totalDurationSec: true },
  });
  if (!book || book.status !== "PUBLISHED") return { ok: false, code: "BOOK_UNAVAILABLE" };

  const chapter = await prisma.chapter.findUnique({ where: { id: input.chapterId } });
  if (!chapter || chapter.bookId !== bookId) return { ok: false, code: "CHAPTER_NOT_IN_BOOK" };

  const last = await prisma.chapter.aggregate({ where: { bookId }, _max: { order: true } });
  // Imports can store durationSec = 0 (unknown): clamp only to a known duration.
  const known = chapter.durationSec > 0;
  const positionSec = known ? Math.min(Math.max(input.positionSec, 0), chapter.durationSec) : Math.max(input.positionSec, 0);
  // Finished needs a known book length and a last chapter of known length; the
  // window shrinks for short chapters so a 20 s chapter isn't finished at 0 s.
  const window = Math.min(COMPLETE_WITHIN_SEC, chapter.durationSec * COMPLETE_WITHIN_FRACTION);
  const completed =
    known &&
    book.totalDurationSec > 0 &&
    chapter.order === last._max.order &&
    positionSec >= chapter.durationSec - window;
  const completedAt = completed ? new Date() : null;

  const progress = await prisma.progress.upsert({
    where: { userId_bookId: { userId, bookId } },
    update: { chapterId: chapter.id, positionSec, completedAt },
    create: { userId, bookId, chapterId: chapter.id, positionSec, completedAt },
  });
  return { ok: true, progress: toProgressRow(progress) };
}

export async function getProgress(userId: string, bookId: string): Promise<ProgressRow | null> {
  const row = await prisma.progress.findUnique({ where: { userId_bookId: { userId, bookId } } });
  return row ? toProgressRow(row) : null;
}

export async function listProgress(
  userId: string,
  status: "in_progress" | "finished",
  page: { cursor?: string; limit: number },
): Promise<Paginated<ProgressItem>> {
  const offset = decodeCursor(page.cursor);
  const rows = await prisma.progress.findMany({
    where: { userId, completedAt: status === "finished" ? { not: null } : null },
    include: { book: true },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: page.limit + 1,
  });
  const hasMore = rows.length > page.limit;
  const items = rows.slice(0, page.limit).map<ProgressItem>((r) => ({
    book: toBookCard(r.book),
    chapterId: r.chapterId,
    positionSec: r.positionSec,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
    available: r.book.status === "PUBLISHED",
  }));
  return { items, nextCursor: hasMore ? encodeCursor(offset + page.limit) : null };
}
