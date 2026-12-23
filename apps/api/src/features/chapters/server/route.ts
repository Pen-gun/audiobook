import type { StreamUrl } from "@audiobook/shared";
import { Hono } from "hono";

import { canListen } from "#src/features/access-control/can-listen";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { prisma } from "#src/lib/prisma-helper";
import { presignGet } from "#src/lib/storage";

const STATUS = {
  UNAUTHENTICATED: 401,
  EMAIL_NOT_VERIFIED: 403,
  PREMIUM_REQUIRED: 403,
  BOOK_UNAVAILABLE: 404,
} as const;

const MESSAGES = {
  UNAUTHENTICATED: "Authentication required",
  EMAIL_NOT_VERIFIED: "Verify your email to listen",
  PREMIUM_REQUIRED: "Premium required",
  BOOK_UNAVAILABLE: "Book is not available",
} as const;

const app = new Hono()
  // GET /api/chapters/:id/stream — short-lived audio URL for a chapter.
  .get("/:id/stream", authMiddleware, async (c) => {
    const { user } = c.get("session");
    const chapter = await prisma.chapter.findUnique({
      where: { id: c.req.param("id") },
      include: { book: { select: { status: true, accessLevel: true } } },
    });
    if (!chapter) return apiJson(c, { error: "Chapter not found", code: "CHAPTER_NOT_FOUND" }, 404);

    const allowed = canListen(user, chapter.book);
    if (!allowed.ok) {
      return apiJson(c, { error: MESSAGES[allowed.code], code: allowed.code }, STATUS[allowed.code]);
    }

    if (chapter.audioKey) {
      const { url, expiresAt } = await presignGet(chapter.audioKey);
      const body: StreamUrl = { url, expiresAt };
      return apiJson(c, body);
    }
    if (chapter.externalAudioUrl) {
      const body: StreamUrl = { url: chapter.externalAudioUrl, expiresAt: null };
      return apiJson(c, body);
    }
    return apiJson(c, { error: "Chapter has no audio", code: "AUDIO_MISSING" }, 404);
  });

export default app;
