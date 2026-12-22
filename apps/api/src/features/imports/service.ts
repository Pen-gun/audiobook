import { type Paginated, decodeCursor, encodeCursor } from "@audiobook/shared";
import type { ImportJob } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";
import { type LibrivoxSearchResult, librivoxSearch } from "./librivox";
import { enqueueImport } from "./queue";

export class ImportConflictError extends Error {
  code = "ALREADY_IMPORTED" as const;
  constructor() {
    super("This LibriVox book is already imported or being imported");
  }
}

export async function searchLibrivox(q: string): Promise<LibrivoxSearchResult[]> {
  const results = await librivoxSearch(q);
  if (!results.length) return results;
  const existing = await prisma.book.findMany({
    where: { source: "LIBRIVOX", sourceExternalId: { in: results.map((r) => r.externalId) } },
    select: { sourceExternalId: true },
  });
  const set = new Set(existing.map((b) => b.sourceExternalId));
  return results.map((r) => ({ ...r, alreadyImported: set.has(r.externalId) }));
}

export async function startImport(userId: string, input: { externalId: string; copyToStorage: boolean }): Promise<ImportJob> {
  const { externalId, copyToStorage } = input;
  const [book, active] = await Promise.all([
    prisma.book.count({ where: { source: "LIBRIVOX", sourceExternalId: externalId } }),
    prisma.importJob.count({ where: { source: "LIBRIVOX", externalId, status: { in: ["QUEUED", "RUNNING"] } } }),
  ]);
  if (book > 0 || active > 0) throw new ImportConflictError();
  const job = await prisma.importJob.create({
    data: { source: "LIBRIVOX", externalId, copyToStorage, createdById: userId },
  });
  enqueueImport(job.id);
  return job;
}

export const getImportJob = (id: string) => prisma.importJob.findUnique({ where: { id } });

export async function listImportJobs(opts: { cursor?: string; limit: number }): Promise<Paginated<ImportJob>> {
  const offset = decodeCursor(opts.cursor);
  const rows = await prisma.importJob.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: opts.limit + 1,
  });
  const hasMore = rows.length > opts.limit;
  return { items: rows.slice(0, opts.limit), nextCursor: hasMore ? encodeCursor(offset + opts.limit) : null };
}
