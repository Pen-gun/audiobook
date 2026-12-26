import { createBookmarkBody, updateBookmarkBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";

import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { rateLimit } from "#src/lib/rate-limit";
import {
  MAX_BOOKMARKS_PER_BOOK,
  createBookmark,
  deleteBookmark,
  listBookmarks,
  updateBookmarkNote,
} from "../service";

const notFound = { error: "Bookmark not found", code: "BOOKMARK_NOT_FOUND" };

// Bookmark writes: 30 per 60 s per user. Must run after the auth middleware.
const writeLimit = rateLimit({
  key: (c) => `bookmark-write:${c.get("session").user.id}`,
  max: 30,
  windowSec: 60,
});

const app = new Hono()
  .get("/", authMiddleware, zValidator("query", z.object({ bookId: z.string().min(1) })), async (c) => {
    const { user } = c.get("session");
    return apiJson(c, { bookmarks: await listBookmarks(user.id, c.req.valid("query").bookId) });
  })
  .post("/", authMiddleware, writeLimit, zValidator("json", createBookmarkBody), async (c) => {
    const { user } = c.get("session");
    const bookmark = await createBookmark(user.id, c.req.valid("json"));
    if (bookmark === "CHAPTER_NOT_IN_BOOK") {
      return apiJson(c, { error: "Chapter does not belong to this book", code: "CHAPTER_NOT_IN_BOOK" }, 400);
    }
    if (bookmark === "LIMIT_REACHED") {
      return apiJson(
        c,
        { error: `You can keep at most ${MAX_BOOKMARKS_PER_BOOK} bookmarks per book`, code: "BOOKMARK_LIMIT" },
        409,
      );
    }
    return apiJson(c, { bookmark }, 201);
  })
  .patch("/:id", authMiddleware, writeLimit, zValidator("json", updateBookmarkBody), async (c) => {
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
