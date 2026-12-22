import { bookListQuery } from "@audiobook/shared";
import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { getPublishedBook, listBooks } from "../service";

const app = new Hono()
  // GET /api/books — public catalogue list/search (published only).
  .get("/", zValidator("query", bookListQuery), async (c) => {
    const page = await listBooks(c.req.valid("query"));
    return apiJson(c, page);
  })
  // GET /api/books/:slug — public book detail.
  .get("/:slug", async (c) => {
    const book = await getPublishedBook(c.req.param("slug"));
    if (!book) return apiJson(c, { error: "Book not found", code: "BOOK_NOT_FOUND" }, 404);
    return apiJson(c, { book });
  });

export default app;
