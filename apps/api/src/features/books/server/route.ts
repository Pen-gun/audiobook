import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { prisma } from "#src/lib/prisma-helper";

const app = new Hono()
  // GET /api/books — list all books with their chapters (chapters ordered).
  .get("/", async (c) => {
    const books = await prisma.book.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        chapters: {
          orderBy: { order: "asc" },
        },
      },
    });
    return apiJson(c, { books });
  })
  // GET /api/books/:id — single book with chapters ordered by `order`.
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
      return apiJson(c, { error: "Book not found" }, 404);
    }

    return apiJson(c, { book });
  });

export default app;
