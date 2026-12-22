import { createBookmarkBody, updateBookmarkBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { createBookmark, deleteBookmark, listBookmarks, updateBookmarkNote } from "../service";

const notFound = { error: "Bookmark not found", code: "BOOKMARK_NOT_FOUND" };

const app = new Hono()
  .get("/", authMiddleware, zValidator("query", z.object({ bookId: z.string().min(1) })), async (c) => {
    const { user } = c.get("session");
    return apiJson(c, { bookmarks: await listBookmarks(user.id, c.req.valid("query").bookId) });
  })
  .post("/", authMiddleware, zValidator("json", createBookmarkBody), async (c) => {
    const { user } = c.get("session");
    const bookmark = await createBookmark(user.id, c.req.valid("json"));
    if (!bookmark) {
      return apiJson(c, { error: "Chapter does not belong to this book", code: "CHAPTER_NOT_IN_BOOK" }, 400);
    }
    return apiJson(c, { bookmark }, 201);
  })
  .patch("/:id", authMiddleware, zValidator("json", updateBookmarkBody), async (c) => {
    const { user } = c.get("session");
    const bookmark = await updateBookmarkNote(user.id, c.req.param("id"), c.req.valid("json").note);
    if (!bookmark) return apiJson(c, notFound, 404);
    return apiJson(c, { bookmark });
  })
  .delete("/:id", authMiddleware, async (c) => {
    const { user } = c.get("session");
    if (!(await deleteBookmark(user.id, c.req.param("id")))) return apiJson(c, notFound, 404);
    return c.body(null, 204);
  });

export default app;
