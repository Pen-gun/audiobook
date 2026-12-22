import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { prisma } from "#src/lib/prisma-helper";

import { upsertProgressBody as upsertProgressSchema } from "@audiobook/shared";

// Both routes require an authenticated Better Auth session.
const app = new Hono()
  // GET /api/progress/:bookId — current user's progress for a book.
  .get("/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    const { bookId } = c.req.param();

    const progress = await prisma.progress.findUnique({
      where: {
        userId_bookId: {
          userId: user.id,
          bookId,
        },
      },
    });

    if (!progress) {
      return apiJson(c, { error: "No progress found for this book" }, 404);
    }

    return apiJson(c, { progress });
  })
  // PUT /api/progress/:bookId — upsert the current user's progress for a book.
  .put(
    "/:bookId",
    authMiddleware,
    zValidator("json", upsertProgressSchema),
    async (c) => {
      const { user } = c.get("session");
      const { bookId } = c.req.param();
      const { chapterId, positionSec } = c.req.valid("json");

      // Guard against pointing progress at a non-existent book.
      const book = await prisma.book.findUnique({ where: { id: bookId } });
      if (!book) {
        return apiJson(c, { error: "Book not found" }, 404);
      }

      const progress = await prisma.progress.upsert({
        where: {
          userId_bookId: {
            userId: user.id,
            bookId,
          },
        },
        update: {
          chapterId,
          positionSec,
        },
        create: {
          userId: user.id,
          bookId,
          chapterId,
          positionSec,
        },
      });

      return apiJson(c, { progress });
    }
  );

export default app;
