import { libraryQuery } from "@audiobook/shared";
import { Hono } from "hono";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { listProgress } from "#src/features/progress/service";
import { isSaved, listSaved, saveBook, unsaveBook } from "../service";

const app = new Hono()
  // GET /api/library?shelf= — registered before /:bookId.
  .get("/", authMiddleware, zValidator("query", libraryQuery), async (c) => {
    const { user } = c.get("session");
    const { shelf, cursor, limit } = c.req.valid("query");
    const page = { cursor, limit };
    const result = shelf === "saved" ? await listSaved(user.id, page) : await listProgress(user.id, shelf, page);
    return apiJson(c, result);
  })
  .get("/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    return apiJson(c, { saved: await isSaved(user.id, c.req.param("bookId")) });
  })
  .put("/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    if (!(await saveBook(user.id, c.req.param("bookId")))) {
      return apiJson(c, { error: "Book not found", code: "BOOK_NOT_FOUND" }, 404);
    }
    return apiJson(c, { saved: true });
  })
  .delete("/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    await unsaveBook(user.id, c.req.param("bookId"));
    return c.body(null, 204);
  });

export default app;
