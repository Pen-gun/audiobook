import type { Bookmark } from "@audiobook/shared";
import type { Bookmark as BookmarkRow } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";

export function toBookmark(b: BookmarkRow): Bookmark {
  return {
    id: b.id,
    userId: b.userId,
    bookId: b.bookId,
    chapterId: b.chapterId,
    positionSec: b.positionSec,
    note: b.note,
    createdAt: b.createdAt.toISOString(),
  };
}

export async function listBookmarks(userId: string, bookId: string): Promise<Bookmark[]> {
  const rows = await prisma.bookmark.findMany({
    where: { userId, bookId },
    orderBy: [{ chapter: { order: "asc" } }, { positionSec: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toBookmark);
}

export async function createBookmark(
  userId: string,
  input: { bookId: string; chapterId: string; positionSec: number; note?: string | null },
): Promise<Bookmark | null> {
  const chapter = await prisma.chapter.findUnique({ where: { id: input.chapterId } });
  if (!chapter || chapter.bookId !== input.bookId) return null;
  const created = await prisma.bookmark.create({
    data: {
      userId,
      bookId: input.bookId,
      chapterId: chapter.id,
      positionSec: Math.min(Math.max(input.positionSec, 0), chapter.durationSec),
      note: input.note ?? null,
    },
  });
  return toBookmark(created);
}

/** Returns null when the bookmark does not exist or belongs to someone else. */
export async function updateBookmarkNote(userId: string, id: string, note: string | null): Promise<Bookmark | null> {
  const { count } = await prisma.bookmark.updateMany({ where: { id, userId }, data: { note } });
  if (count === 0) return null;
  const row = await prisma.bookmark.findFirst({ where: { id, userId } });
  return row ? toBookmark(row) : null;
}

export async function deleteBookmark(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.bookmark.deleteMany({ where: { id, userId } });
  return count > 0;
}
