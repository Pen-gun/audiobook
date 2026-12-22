import { prisma } from "#src/lib/prisma-helper";

export function listBookmarks(userId: string, bookId: string) {
  return prisma.bookmark.findMany({
    where: { userId, bookId },
    orderBy: [{ chapter: { order: "asc" } }, { positionSec: "asc" }, { createdAt: "asc" }],
  });
}

export async function createBookmark(
  userId: string,
  input: { bookId: string; chapterId: string; positionSec: number; note?: string | null },
) {
  const chapter = await prisma.chapter.findUnique({ where: { id: input.chapterId } });
  if (!chapter || chapter.bookId !== input.bookId) return null;
  return prisma.bookmark.create({
    data: {
      userId,
      bookId: input.bookId,
      chapterId: chapter.id,
      positionSec: Math.min(Math.max(input.positionSec, 0), chapter.durationSec),
      note: input.note ?? null,
    },
  });
}

/** Returns null when the bookmark does not exist or belongs to someone else. */
export async function updateBookmarkNote(userId: string, id: string, note: string | null) {
  const { count } = await prisma.bookmark.updateMany({ where: { id, userId }, data: { note } });
  if (count === 0) return null;
  return prisma.bookmark.findFirst({ where: { id, userId } });
}

export async function deleteBookmark(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.bookmark.deleteMany({ where: { id, userId } });
  return count > 0;
}
