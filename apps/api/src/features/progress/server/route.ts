import { paginationQuery, upsertProgressBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { getProgress, listProgress, upsertProgress } from "../service";

const listQuery = paginationQuery.extend({
  status: z.enum(["in_progress", "finished"]).default("in_progress"),
});

const app = new Hono()
  // GET /api/progress?status= — registered before /:bookId.
  .get("/", authMiddleware, zValidator("query", listQuery), async (c) => {
    const { user } = c.get("session");
    const { status, cursor, limit } = c.req.valid("query");
    return apiJson(c, await listProgress(user.id, status, { cursor, limit }));
  })
  // GET /api/progress/:bookId — null when nothing recorded yet.
  .get("/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    const progress = await getProgress(user.id, c.req.param("bookId"));
    return apiJson(c, { progress });
  })
  // PUT /api/progress/:bookId
  .put("/:bookId", authMiddleware, zValidator("json", upsertProgressBody), async (c) => {
    const { user } = c.get("session");
    const result = await upsertProgress(user.id, c.req.param("bookId"), c.req.valid("json"));
    if (!result.ok) {
      return result.code === "BOOK_UNAVAILABLE"
        ? apiJson(c, { error: "Book is not available", code: result.code }, 404)
        : apiJson(c, { error: "Chapter does not belong to this book", code: result.code }, 400);
    }
    return apiJson(c, { progress: result.progress });
  });

export default app;
