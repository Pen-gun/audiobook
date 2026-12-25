import { randomUUID } from "node:crypto";
import { errorFields, log } from "#src/lib/log";
import { prisma } from "#src/lib/prisma-helper";
import { uniqueSlug } from "#src/lib/slug";
import { buildObjectKey, deleteObjects, putObjectFromStream, UPLOAD_RULES } from "#src/lib/storage";
import { librivoxFetchBook } from "./librivox";
import { type ImportedBook, mapLibrivoxBook } from "./mapper";

const MAX_ERROR_LEN = 500;
// Per-file download budget; generous because audio files can be hundreds of MB.
const DOWNLOAD_TIMEOUT_MS = 10 * 60_000;

const pending: string[] = [];
let draining: Promise<void> | null = null;

/** Queue a job for the in-process sequential worker. Does nothing under NODE_ENV=test. */
export function enqueueImport(jobId: string): void {
  if (process.env.NODE_ENV === "test") return;
  pending.push(jobId);
  draining ??= drain();
}

/**
 * Shutdown: drop queued jobs (they stay QUEUED in the DB and resume on next boot).
 * A job already running is not awaited; it is left RUNNING and resumed on boot.
 */
export function stopImports(): void {
  pending.length = 0;
}

async function drain(): Promise<void> {
  try {
    for (let id = pending.shift(); id; id = pending.shift()) {
      try {
        await runImport(id);
      } catch (err) {
        log("error", "import.crashed", { jobId: id, ...errorFields(err) });
      }
    }
  } finally {
    draining = null;
  }
}

/** Boot-time: re-enqueue jobs left QUEUED or RUNNING by a previous process. */
export async function resumePendingImports(): Promise<void> {
  const jobs = await prisma.importJob.findMany({
    where: { status: { in: ["QUEUED", "RUNNING"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  for (const j of jobs) enqueueImport(j.id);
}

/**
 * Short, admin-safe text for ImportJob.error: "<ErrorClass>: <first line>".
 * Prisma messages embed query invocation text, so they keep only class + code.
 */
function errorMessage(err: unknown): string {
  if (!(err instanceof Error)) return (String(err) || "Import failed").slice(0, MAX_ERROR_LEN);
  const name = err.name || err.constructor?.name || "Error";
  if (name.startsWith("Prisma")) {
    const code = (err as { code?: unknown }).code;
    return `${name}${typeof code === "string" ? ` ${code}` : ""}: database error`.slice(0, MAX_ERROR_LEN);
  }
  const first = (err.message || "Import failed").split("\n")[0]!.trim();
  return `${name}: ${first}`.slice(0, MAX_ERROR_LEN);
}

async function copyToS3(
  url: string,
  kind: "audio" | "cover",
  bookId: string,
  uploaded: string[],
  fallbackType: string,
): Promise<string> {
  const maxBytes = UPLOAD_RULES[kind].maxBytes;
  const tooLarge = () => new Error(`Download too large (limit ${maxBytes} bytes) for ${url}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}) for ${url}`);
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body.cancel().catch(() => {});
    throw tooLarge();
  }
  let seen = 0;
  const limited = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        seen += chunk.byteLength;
        if (seen > maxBytes) ctrl.error(tooLarge());
        else ctrl.enqueue(chunk);
      },
    }),
  );
  let type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!(UPLOAD_RULES[kind].types as readonly string[]).includes(type)) type = fallbackType;
  const key = buildObjectKey(kind, bookId, type);
  uploaded.push(key);
  await putObjectFromStream(key, limited, type);
  return key;
}

export async function runImport(jobId: string): Promise<void> {
  // Claim: only QUEUED/RUNNING jobs run; anything else is a no-op.
  const claimed = await prisma.importJob.updateMany({
    where: { id: jobId, status: { in: ["QUEUED", "RUNNING"] } },
    data: { status: "RUNNING", error: null },
  });
  if (claimed.count === 0) return;
  const job = await prisma.importJob.findUniqueOrThrow({ where: { id: jobId } });

  const uploaded: string[] = [];
  const startedAt = Date.now();
  log("info", "import.started", { jobId, externalId: job.externalId, copyToStorage: job.copyToStorage });
  try {
    const mapped: ImportedBook = mapLibrivoxBook(await librivoxFetchBook(job.externalId));
    await prisma.importJob.update({ where: { id: jobId }, data: { title: mapped.title } });
    const bookId = randomUUID();

    let coverKey: string | null = null;
    const audioKeys: (string | null)[] = [];
    if (job.copyToStorage) {
      for (const ch of mapped.chapters) {
        audioKeys.push(await copyToS3(ch.sourceUrl, "audio", bookId, uploaded, "audio/mpeg"));
      }
    }
    // Always copied, also when the audio stays on LibriVox: books only show covers from our storage.
    if (mapped.coverSourceUrl) {
      try {
        coverKey = await copyToS3(mapped.coverSourceUrl, "cover", bookId, uploaded, "image/jpeg");
      } catch (err) {
        // Cover is optional; skip it and drop any partial upload.
        log("warn", "import.cover_skipped", { jobId, externalId: job.externalId, ...errorFields(err) });
        const partial = uploaded.length > audioKeys.length ? uploaded.pop() : undefined;
        if (partial) await deleteObjects([partial]);
        coverKey = null;
      }
    }

    const slug = await uniqueSlug(mapped.title, async (s) => (await prisma.book.count({ where: { slug: s } })) > 0);
    await prisma.$transaction(async (tx) => {
      await tx.book.create({
        data: {
          id: bookId,
          slug,
          title: mapped.title,
          authorName: mapped.authorName,
          description: mapped.description || null,
          language: mapped.language,
          publishedYear: mapped.publishedYear,
          coverKey,
          totalDurationSec: mapped.chapters.reduce((s, c) => s + c.durationSec, 0),
          ownerId: job.createdById,
          source: "LIBRIVOX",
          sourceExternalId: job.externalId,
          status: "DRAFT",
          accessLevel: "FREE",
          chapters: {
            create: mapped.chapters.map((c, i) => ({
              title: c.title,
              order: c.order,
              durationSec: c.durationSec,
              ...(job.copyToStorage ? { audioKey: audioKeys[i] } : { externalAudioUrl: c.sourceUrl }),
            })),
          },
        },
        select: { id: true },
      });
      await tx.importJob.update({ where: { id: jobId }, data: { status: "DONE", bookId } });
    });
    log("info", "import.succeeded", {
      jobId,
      externalId: job.externalId,
      bookId,
      chapters: mapped.chapters.length,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    log("error", "import.failed", {
      jobId,
      externalId: job.externalId,
      durationMs: Date.now() - startedAt,
      ...errorFields(err),
    });
    if (uploaded.length) await deleteObjects(uploaded);
    // Conditional so a concurrent duplicate run can never overwrite a DONE job.
    await prisma.importJob.updateMany({
      where: { id: jobId, status: "RUNNING" },
      data: { status: "FAILED", error: errorMessage(err) },
    });
  }
}
