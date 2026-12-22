import { type Paginated, decodeCursor, encodeCursor } from "@audiobook/shared";
import type { BookCard } from "@audiobook/shared";
import { toBookCard } from "#src/features/books/mappers";
import { prisma } from "#src/lib/prisma-helper";

export type LibraryItemDto = { book: BookCard; addedAt: string; available: boolean };

/** Returns false when the book doesn't exist or isn't published. */
export async function saveBook(userId: string, bookId: string): Promise<boolean> {
  const book = await prisma.book.findUnique({ where: { id: bookId }, select: { status: true } });
  if (!book || book.status !== "PUBLISHED") return false;
  await prisma.libraryItem.upsert({
    where: { userId_bookId: { userId, bookId } },
    update: {},
    create: { userId, bookId },
  });
  return true;
}

export async function unsaveBook(userId: string, bookId: string): Promise<void> {
  await prisma.libraryItem.deleteMany({ where: { userId, bookId } });
}

export async function isSaved(userId: string, bookId: string): Promise<boolean> {
  const item = await prisma.libraryItem.findUnique({
    where: { userId_bookId: { userId, bookId } },
    select: { id: true },
  });
  return item !== null;
}

export async function listSaved(
  userId: string,
  page: { cursor?: string; limit: number },
): Promise<Paginated<LibraryItemDto>> {
  const offset = decodeCursor(page.cursor);
  const rows = await prisma.libraryItem.findMany({
    where: { userId },
    include: { book: true },
    orderBy: [{ addedAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: page.limit + 1,
  });
  const hasMore = rows.length > page.limit;
  const items = rows.slice(0, page.limit).map<LibraryItemDto>((r) => ({
    book: toBookCard(r.book),
    addedAt: r.addedAt.toISOString(),
    available: r.book.status === "PUBLISHED",
  }));
  return { items, nextCursor: hasMore ? encodeCursor(offset + page.limit) : null };
}
