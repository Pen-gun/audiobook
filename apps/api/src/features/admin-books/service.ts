import {
  type AdminBook,
  type AdminBookListItem,
  type CreateBookBody,
  type Paginated,
  type UpdateBookBody,
  decodeCursor,
  encodeCursor,
} from "@audiobook/shared";
import { Prisma } from "#generated/prisma/client";
import type { BookStatus } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";
import { uniqueSlug } from "#src/lib/slug";
import { deleteObjects, publicCoverUrl } from "#src/lib/storage";

export class ServiceError extends Error {
  constructor(
    public status: 400 | 404 | 409,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const detailInclude = {
  genres: { include: { genre: true } },
  chapters: { orderBy: { order: "asc" } },
  owner: { select: { id: true, name: true } },
} satisfies Prisma.BookInclude;

type DetailRow = Prisma.BookGetPayload<{ include: typeof detailInclude }>;

/** Admin view: includes storage keys (never exposed to listeners). */
function toAdminBook(b: DetailRow): AdminBook {
  const { searchVector: _sv, genres, ...rest } = b as DetailRow & { searchVector?: unknown };
  // Overriding keys already in `rest` keeps the original JSON key order.
  return {
    ...rest,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
    coverUrl: publicCoverUrl(b.coverKey),
    genres: genres.map((g) => ({ id: g.genre.id, name: g.genre.name, slug: g.genre.slug })),
  };
}
export type { AdminBook } from "@audiobook/shared";

export async function getAdminBook(id: string): Promise<AdminBook | null> {
  const row = await prisma.book.findUnique({ where: { id }, include: detailInclude });
  return row ? toAdminBook(row) : null;
}

export async function getBookOwner(id: string): Promise<{ id: string; ownerId: string; status: BookStatus; coverKey: string | null } | null> {
  return prisma.book.findUnique({ where: { id }, select: { id: true, ownerId: true, status: true, coverKey: true } });
}

async function assertGenres(tx: Prisma.TransactionClient, genreIds: string[]): Promise<string[]> {
  const ids = [...new Set(genreIds)];
  if (ids.length === 0) return ids;
  const found = await tx.genre.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new ServiceError(400, "INVALID_GENRE", "Unknown genre id");
  return ids;
}

export async function listAdminBooks(opts: {
  ownerId?: string;
  q?: string;
  status?: BookStatus;
  cursor?: string;
  limit: number;
}): Promise<Paginated<AdminBookListItem>> {
  const offset = decodeCursor(opts.cursor);
  const q = opts.q?.trim();
  const where: Prisma.BookWhereInput = {
    ...(opts.ownerId ? { ownerId: opts.ownerId } : {}),
    ...(opts.status ? { status: opts.status } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { authorName: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const rows = await prisma.book.findMany({
    where,
    include: { _count: { select: { chapters: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: opts.limit + 1,
  });
  const hasMore = rows.length > opts.limit;
  const items = rows.slice(0, opts.limit).map((r): AdminBookListItem => {
    const { searchVector: _sv, _count, ...rest } = r as typeof r & { searchVector?: unknown };
    return {
      ...rest,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      coverUrl: publicCoverUrl(r.coverKey),
      chapterCount: _count.chapters,
    };
  });
  return { items, nextCursor: hasMore ? encodeCursor(offset + opts.limit) : null };
}

export async function createAdminBook(ownerId: string, body: CreateBookBody): Promise<AdminBook> {
  const { genreIds, ...fields } = body;
  for (let attempt = 0; ; attempt++) {
    try {
      const id = await prisma.$transaction(async (tx) => {
        const ids = await assertGenres(tx, genreIds);
        const slug = await uniqueSlug(fields.title, async (s) => (await tx.book.count({ where: { slug: s } })) > 0);
        const book = await tx.book.create({
          data: {
            ...fields,
            slug,
            ownerId,
            status: "DRAFT",
            source: "UPLOAD",
            genres: { create: ids.map((genreId) => ({ genreId })) },
          },
          select: { id: true },
        });
        return book.id;
      });
      return (await getAdminBook(id))!;
    } catch (err) {
      // Concurrent create with the same title raced on the slug: retry with a fresh check.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && attempt < 4) continue;
      throw err;
    }
  }
}

export async function updateAdminBook(id: string, body: UpdateBookBody): Promise<AdminBook> {
  const { genreIds, coverKey, ...fields } = body;
  if (coverKey != null && !coverKey.startsWith(`covers/${id}/`)) {
    throw new ServiceError(400, "INVALID_KEY", "Cover key does not belong to this book");
  }
  const previousCover = await prisma.$transaction(async (tx) => {
    const current = await tx.book.findUnique({ where: { id }, select: { coverKey: true } });
    if (!current) throw new ServiceError(404, "BOOK_NOT_FOUND", "Book not found");
    const ids = genreIds ? await assertGenres(tx, genreIds) : undefined;
    if (ids) await tx.bookGenre.deleteMany({ where: { bookId: id } });
    await tx.book.update({
      where: { id },
      data: {
        ...fields,
        ...(coverKey !== undefined ? { coverKey } : {}),
        ...(ids ? { genres: { create: ids.map((genreId) => ({ genreId })) } } : {}),
      },
    });
    return coverKey !== undefined && current.coverKey && current.coverKey !== coverKey ? current.coverKey : null;
  });
  if (previousCover) await deleteObjects([previousCover]);
  return (await getAdminBook(id))!;
}

/** Serialises chapter/status writes per book: take this first in every such transaction. */
export async function lockBook(tx: Prisma.TransactionClient, bookId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Book" WHERE id = ${bookId} FOR UPDATE`;
  if (rows.length === 0) throw new ServiceError(404, "BOOK_NOT_FOUND", "Book not found");
}

export async function setBookStatus(id: string, status: BookStatus): Promise<AdminBook> {
  await prisma.$transaction(async (tx) => {
    await lockBook(tx, id);
    if (status === "PUBLISHED" && (await tx.chapter.count({ where: { bookId: id } })) === 0) {
      throw new ServiceError(400, "NO_CHAPTERS", "A book needs at least one chapter to be published");
    }
    await tx.book.update({ where: { id }, data: { status } });
  });
  return (await getAdminBook(id))!;
}

/** Permanently removes an ARCHIVED book and its stored objects. */
export async function deleteBookPermanently(id: string): Promise<void> {
  const keys = await prisma.$transaction(async (tx) => {
    const book = await tx.book.findUnique({
      where: { id },
      select: { status: true, coverKey: true, chapters: { select: { audioKey: true } } },
    });
    if (!book) throw new ServiceError(404, "BOOK_NOT_FOUND", "Book not found");
    if (book.status !== "ARCHIVED") throw new ServiceError(409, "NOT_ARCHIVED", "Only archived books can be deleted");
    const collected = [book.coverKey, ...book.chapters.map((c) => c.audioKey)].filter((k): k is string => !!k);
    // Progress.chapterId is RESTRICT: remove progress before the cascade removes chapters.
    await tx.progress.deleteMany({ where: { bookId: id } });
    await tx.book.delete({ where: { id } });
    return collected;
  });
  if (keys.length > 0) await deleteObjects(keys);
}
