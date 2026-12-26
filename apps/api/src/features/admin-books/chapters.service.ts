import type { CreateChapterBody } from "@audiobook/shared";
import { Prisma } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";
import { deleteObjects, objectExists } from "#src/lib/storage";
import { ServiceError, lockBook } from "./service";

type Tx = Prisma.TransactionClient;

async function recomputeDuration(tx: Tx, bookId: string): Promise<void> {
  const agg = await tx.chapter.aggregate({ where: { bookId }, _sum: { durationSec: true } });
  await tx.book.update({ where: { id: bookId }, data: { totalDurationSec: agg._sum.durationSec ?? 0 } });
}

/** P2002 on Chapter.audioKey. Meta shape differs between engines/adapters, so match loosely. */
function isAudioKeyConflict(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002" &&
    JSON.stringify(err.meta ?? {}).includes("audioKey")
  );
}

export async function addChapter(bookId: string, body: CreateChapterBody) {
  if (body.audioKey !== undefined) {
    if (!body.audioKey.startsWith(`audio/${bookId}/`) || !(await objectExists(body.audioKey))) {
      throw new ServiceError(400, "INVALID_KEY", "Audio key is invalid or the object was not uploaded");
    }
  }
  try {
    return await insertChapter(bookId, body);
  } catch (err) {
    if (isAudioKeyConflict(err)) {
      throw new ServiceError(409, "AUDIO_KEY_IN_USE", "This audio object is already used by another chapter");
    }
    throw err;
  }
}

function insertChapter(bookId: string, body: CreateChapterBody) {
  return prisma.$transaction(async (tx) => {
    await lockBook(tx, bookId);
    const max = await tx.chapter.aggregate({ where: { bookId }, _max: { order: true } });
    const chapter = await tx.chapter.create({
      data: {
        bookId,
        title: body.title,
        durationSec: body.durationSec,
        audioKey: body.audioKey,
        externalAudioUrl: body.externalAudioUrl,
        order: (max._max.order ?? 0) + 1,
      },
    });
    await recomputeDuration(tx, bookId);
    return chapter;
  });
}

export async function renameChapter(bookId: string, chapterId: string, title: string) {
  const res = await prisma.chapter.updateMany({ where: { id: chapterId, bookId }, data: { title } });
  if (res.count === 0) throw new ServiceError(404, "CHAPTER_NOT_FOUND", "Chapter not found");
  return prisma.chapter.findUniqueOrThrow({ where: { id: chapterId } });
}

export async function reorderChapters(bookId: string, chapterIds: string[]) {
  return prisma.$transaction(async (tx) => {
    await lockBook(tx, bookId);
    const existing = await tx.chapter.findMany({ where: { bookId }, select: { id: true } });
    const known = new Set(existing.map((c) => c.id));
    const given = new Set(chapterIds);
    if (given.size !== chapterIds.length || chapterIds.length !== known.size || chapterIds.some((id) => !known.has(id))) {
      throw new ServiceError(400, "ORDER_MISMATCH", "chapterIds must be exactly the book's chapters");
    }
    // Two phases so the (bookId, order) unique constraint never collides mid-update.
    for (const [i, id] of chapterIds.entries()) {
      await tx.chapter.update({ where: { id }, data: { order: -(i + 1) } });
    }
    for (const [i, id] of chapterIds.entries()) {
      await tx.chapter.update({ where: { id }, data: { order: i + 1 } });
    }
    return tx.chapter.findMany({ where: { bookId }, orderBy: { order: "asc" } });
  });
}

export async function deleteChapter(bookId: string, chapterId: string): Promise<void> {
  const audioKey = await prisma.$transaction(async (tx) => {
    await lockBook(tx, bookId);
    const chapters = await tx.chapter.findMany({ where: { bookId }, orderBy: { order: "asc" } });
    const idx = chapters.findIndex((c) => c.id === chapterId);
    if (idx === -1) throw new ServiceError(404, "CHAPTER_NOT_FOUND", "Chapter not found");
    const target = chapters[idx]!;
    // Lock the chapter row so a listener's concurrent progress write cannot point a row
    // at it between the relocation below and the delete (Progress.chapterId is RESTRICT).
    await tx.$queryRaw`SELECT id FROM "Chapter" WHERE id = ${chapterId} FOR UPDATE`;
    if (chapters.length === 1) {
      const book = await tx.book.findUniqueOrThrow({ where: { id: bookId }, select: { status: true } });
      if (book.status === "PUBLISHED") {
        throw new ServiceError(409, "LAST_CHAPTER", "A published book must keep at least one chapter");
      }
    }
    // Progress.chapterId is RESTRICT: relocate to the next (else previous) chapter first.
    const fallback = chapters[idx + 1] ?? chapters[idx - 1];
    if (fallback) {
      await tx.progress.updateMany({
        where: { chapterId },
        data: { chapterId: fallback.id, positionSec: 0, completedAt: null },
      });
    } else {
      await tx.progress.deleteMany({ where: { chapterId } });
    }
    await tx.chapter.delete({ where: { id: chapterId } });
    // Compact orders 1..n; ascending shifts never collide because the gap is already free.
    for (const c of chapters.slice(idx + 1)) {
      await tx.chapter.update({ where: { id: c.id }, data: { order: c.order - 1 } });
    }
    await recomputeDuration(tx, bookId);
    return target.audioKey;
  });
  if (audioKey) await deleteObjects([audioKey]);
}
