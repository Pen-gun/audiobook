import { canOnResource, presignUploadBody } from "@audiobook/shared";
import { Hono } from "hono";
import { accessMiddleware } from "#src/features/access-control/middleware";
import { getBookOwner } from "#src/features/admin-books/service";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { apiZValidator as zValidator } from "#src/lib/apiHelper/api-validator";
import { authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { UploadError, presignUpload } from "../service";

const app = new Hono().post(
  "/presign",
  authMiddleware,
  accessMiddleware,
  zValidator("json", presignUploadBody),
  async (c) => {
    const body = c.req.valid("json");
    const owner = await getBookOwner(body.bookId);
    if (!owner) return apiJson(c, { error: "Book not found", code: "BOOK_NOT_FOUND" }, 404);
    if (!canOnResource(c.get("access"), "book:update", owner.ownerId)) {
      return apiJson(c, { error: "Forbidden", code: "FORBIDDEN" }, 403);
    }
    try {
      return apiJson(c, await presignUpload(body));
    } catch (err) {
      if (err instanceof UploadError) return apiJson(c, { error: err.message, code: err.code }, 400);
      throw err;
    }
  },
);

export default app;
