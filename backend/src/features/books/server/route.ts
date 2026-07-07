import { Hono } from "hono";

import { prisma } from "../../../lib/prisma";

const app = new Hono()
  // GET /books — list all books with their chapters (chapters ordered).
  .get("/", async (c) => {
    const books = await prisma.book.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        chapters: {
          orderBy: { order: "asc" },
        },
      },
    });
    return c.json({ data: books });
  })
  // GET /books/:id — single book with chapters ordered by `order`.
  .get("/:id", async (c) => {
    const { id } = c.req.param();
    const book = await prisma.book.findUnique({
      where: { id },
      include: {
        chapters: {
          orderBy: { order: "asc" },
        },
      },
    });

    if (!book) {
      return c.json({ error: "Book not found" }, 404);
    }

    return c.json({ data: book });
  });

export default app;
