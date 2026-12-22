import {
  bookStatusSchema,
  canOnResource,
  createBookBody,
  createChapterBody,
  hasAnyPermission,
  hasPermission,
  paginationQuery,
  type PermissionKey,
  reorderChaptersBody,
  setBookStatusBody,
  updateBookBody,
} from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";
import { canReadBook } from "#src/features/access-control/book-access";
import { accessMiddleware, requirePermission, requireSuperAdmin } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { auditLog } from "#src/lib/log";
import { addChapter, deleteChapter, renameChapter, reorderChapters } from "../chapters.service";
import {
  ServiceError,
  createAdminBook,
  deleteBookPermanently,
  getAdminBook,
  getBookOwner,
  listAdminBooks,
  setBookStatus,
  updateAdminBook,
} from "../service";

const listQuery = paginationQuery.extend({
  q: z.string().optional(),
  status: bookStatusSchema.optional(),
});
const chapterTitleBody = z.object({ title: z.string().min(1).max(200) });

const forbidden = (c: Parameters<typeof apiJson>[0]) =>
  apiJson(c, { error: "Forbidden", code: "FORBIDDEN" } as const, 403);
const notFound = (c: Parameters<typeof apiJson>[0]) =>
  apiJson(c, { error: "Book not found", code: "BOOK_NOT_FOUND" } as const, 404);
const fail = (c: Parameters<typeof apiJson>[0], err: unknown) => {
  if (err instanceof ServiceError) return apiJson(c, { error: err.message, code: err.code }, err.status);
  throw err;
};

const READ_PERMISSIONS: PermissionKey[] = ["book:update:any", "book:update:own", "book:publish"];

// Session + permission context, read once. Ownership is checked in each handler.
const authed = [authMiddleware, accessMiddleware] as const;

const app = new Hono()
  // Read access: editors (own/any) and reviewers (book:publish, read-only, all books).
  .get("/", requirePermission(...READ_PERMISSIONS), zValidator("query", listQuery), async (c) => {
    const { q, status, cursor, limit } = c.req.valid("query");
    const access = c.get("access");
    const ownOnly = !hasAnyPermission(access, ["book:update:any", "book:publish"]);
    return apiJson(c, await listAdminBooks({ ownerId: ownOnly ? access.userId : undefined, q, status, cursor, limit }));
  })
  .post("/", requirePermission("book:create"), zValidator("json", createBookBody), async (c) => {
    try {
      const book = await createAdminBook(c.get("session").user.id, c.req.valid("json"));
      return apiJson(c, { book }, 201);
    } catch (err) {
      return fail(c, err);
    }
  })
  .get("/:id", ...authed, async (c) => {
    const book = await getAdminBook(c.req.param("id"));
    if (!book) return notFound(c);
    if (!canReadBook(c.get("access"), book.ownerId)) return forbidden(c);
    return apiJson(c, { book });
  })
  .patch("/:id", ...authed, zValidator("json", updateBookBody), async (c) => {
    const id = c.req.param("id");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) return forbidden(c);
    try {
      return apiJson(c, { book: await updateAdminBook(id, c.req.valid("json")) });
    } catch (err) {
      return fail(c, err);
    }
  })
  .post("/:id/status", ...authed, zValidator("json", setBookStatusBody), async (c) => {
    const id = c.req.param("id");
    const { status } = c.req.valid("json");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    const access = c.get("access");
    const allowed =
      status === "PUBLISHED"
        ? hasPermission(access, "book:publish")
        : owner.status === "PUBLISHED" && (status === "DRAFT" || status === "PENDING")
          ? hasPermission(access, "book:publish") || canOnResource(access, "book:update", owner.ownerId)
          : status === "ARCHIVED"
          ? canOnResource(access, "book:delete", owner.ownerId)
          : canOnResource(access, "book:update", owner.ownerId);
    if (!allowed) return forbidden(c);
    try {
      const book = await setBookStatus(id, status);
      auditLog(c, "book.status_changed", { targetId: id, from: owner.status, to: status });
      return apiJson(c, { book });
    } catch (err) {
      return fail(c, err);
    }
  })
  .delete("/:id", requireSuperAdmin, async (c) => {
    try {
      await deleteBookPermanently(c.req.param("id"));
      auditLog(c, "book.deleted", { targetId: c.req.param("id") });
      return c.body(null, 204);
    } catch (err) {
      return fail(c, err);
    }
  })
  .post("/:id/chapters", ...authed, zValidator("json", createChapterBody), async (c) => {
    const id = c.req.param("id");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) return forbidden(c);
    try {
      return apiJson(c, { chapter: await addChapter(id, c.req.valid("json")) }, 201);
    } catch (err) {
      return fail(c, err);
    }
  })
  // Registered before /:chapterId routes; different methods, so no clash either way.
  .put("/:id/chapters/order", ...authed, zValidator("json", reorderChaptersBody), async (c) => {
    const id = c.req.param("id");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) return forbidden(c);
    try {
      return apiJson(c, { chapters: await reorderChapters(id, c.req.valid("json").chapterIds) });
    } catch (err) {
      return fail(c, err);
    }
  })
  .patch("/:id/chapters/:chapterId", ...authed, zValidator("json", chapterTitleBody), async (c) => {
    const id = c.req.param("id");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) return forbidden(c);
    try {
      return apiJson(c, { chapter: await renameChapter(id, c.req.param("chapterId"), c.req.valid("json").title) });
    } catch (err) {
      return fail(c, err);
    }
  })
  .delete("/:id/chapters/:chapterId", ...authed, async (c) => {
    const id = c.req.param("id");
    const owner = await getBookOwner(id);
    if (!owner) return notFound(c);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) return forbidden(c);
    try {
      await deleteChapter(id, c.req.param("chapterId"));
      auditLog(c, "chapter.deleted", { targetId: c.req.param("chapterId"), bookId: id });
      return c.body(null, 204);
    } catch (err) {
      return fail(c, err);
    }
  });

export default app;
