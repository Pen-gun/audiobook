import { paginationQuery, upsertReviewBody } from "@audiobook/shared";
import { Hono } from "hono";
import { z } from "zod";

import { requirePermission } from "#src/features/access-control/middleware";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { rateLimit } from "#src/lib/rate-limit";
import {
  deleteOwnReview,
  deleteReviewById,
  getMyReview,
  listReviews,
  upsertReview,
} from "../service";

const bookNotFound = { error: "Book not found", code: "BOOK_NOT_FOUND" };
const reviewNotFound = { error: "Review not found", code: "REVIEW_NOT_FOUND" };

const listQuery = paginationQuery.extend({ bookId: z.string().min(1) });

// Review writes: 10 per 60 s per user. Must run after the auth middleware.
const writeLimit = rateLimit({
  key: (c) => `review-write:${c.get("session").user.id}`,
  max: 10,
  windowSec: 60,
});

const app = new Hono()
  // GET /api/reviews?bookId= — public.
  .get("/", zValidator("query", listQuery), async (c) => {
    const { bookId, cursor, limit } = c.req.valid("query");
    const result = await listReviews(bookId, { cursor, limit });
    if (!result) return apiJson(c, bookNotFound, 404);
    return apiJson(c, result);
  })
  // Static-prefix routes before /:bookId.
  .get("/mine/:bookId", authMiddleware, async (c) => {
    const { user } = c.get("session");
    return apiJson(c, { review: await getMyReview(user.id, c.req.param("bookId")) });
  })
  // Moderation: permission-gated, not subject to the listener write limiter.
  .delete("/id/:reviewId", requirePermission("review:delete:any"), async (c) => {
    if (!(await deleteReviewById(c.req.param("reviewId")))) return apiJson(c, reviewNotFound, 404);
    return c.body(null, 204);
  })
  .put("/:bookId", authMiddleware, writeLimit, zValidator("json", upsertReviewBody), async (c) => {
    const { user } = c.get("session");
    const review = await upsertReview(user.id, c.req.param("bookId"), c.req.valid("json"));
    if (!review) return apiJson(c, bookNotFound, 404);
    return apiJson(c, { review });
  })
  .delete("/:bookId", authMiddleware, writeLimit, async (c) => {
    const { user } = c.get("session");
    if (!(await deleteOwnReview(user.id, c.req.param("bookId")))) return apiJson(c, reviewNotFound, 404);
    return c.body(null, 204);
  });

export default app;
