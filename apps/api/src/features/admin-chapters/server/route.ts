import { Hono } from "hono";

import { canReadBook } from "#src/features/access-control/book-access";
import { accessMiddleware } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { prisma } from "#src/lib/prisma-helper";
import { presignGet } from "#src/lib/storage";

const app = new Hono()
  // GET /api/admin/chapters/:id/stream — preview a chapter of a book in any
  // status (e.g. a DRAFT before publishing). Same shape as the public stream.
  .get("/:id/stream", authMiddleware, accessMiddleware, async (c) => {
    const chapter = await prisma.chapter.findUnique({
      where: { id: c.req.param("id") },
      select: { audioKey: true, externalAudioUrl: true, book: { select: { ownerId: true } } },
    });
    if (!chapter) return apiJson(c, { error: "Chapter not found", code: "CHAPTER_NOT_FOUND" }, 404);
    if (!canReadBook(c.get("access"), chapter.book.ownerId)) {
      return apiJson(c, { error: "Forbidden", code: "FORBIDDEN" }, 403);
    }
    if (chapter.audioKey) {
      const { url, expiresAt } = await presignGet(chapter.audioKey);
      return apiJson(c, { url, expiresAt });
    }
    if (chapter.externalAudioUrl) {
      return apiJson(c, { url: chapter.externalAudioUrl, expiresAt: null });
    }
    return apiJson(c, { error: "Chapter has no audio", code: "AUDIO_MISSING" }, 404);
  });

export default app;
