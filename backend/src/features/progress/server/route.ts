import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";

import { prisma } from "../../../lib/prisma";
import { sessionMiddleware } from "../../../lib/session-middleware";
import { upsertProgressSchema } from "../schemas";

// Both routes require an authenticated Better Auth session.
const app = new Hono()
  // GET /progress/:bookId — current user's progress for a book.
  .get("/:bookId", sessionMiddleware, async (c) => {
    const user = c.get("user");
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
      return c.json({ error: "No progress found for this book" }, 404);
    }

    return c.json({ data: progress });
  })
  // PUT /progress/:bookId — upsert the current user's progress for a book.
  .put(
    "/:bookId",
    sessionMiddleware,
    zValidator("json", upsertProgressSchema),
    async (c) => {
      const user = c.get("user");
      const { bookId } = c.req.param();
      const { chapterId, positionSec } = c.req.valid("json");

      // Guard against pointing progress at a non-existent book.
      const book = await prisma.book.findUnique({ where: { id: bookId } });
      if (!book) {
        return c.json({ error: "Book not found" }, 404);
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

      return c.json({ data: progress });
    }
  );

export default app;
