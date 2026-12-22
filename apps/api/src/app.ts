import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import adminRoles from "#src/features/admin-roles/server/route";
import adminUsers from "#src/features/admin-users/server/route";
import adminImports from "#src/features/imports/server/route";
import adminBooks from "#src/features/admin-books/server/route";
import me from "#src/features/access-control/server/route";
import authentication from "#src/features/auth/server/route";
import bookmarks from "#src/features/bookmarks/server/route";
import books from "#src/features/books/server/route";
import chapters from "#src/features/chapters/server/route";
import genres from "#src/features/genres/server/route";
import home from "#src/features/home/server/route";
import library from "#src/features/library/server/route";
import progress from "#src/features/progress/server/route";
import reviews from "#src/features/reviews/server/route";
import uploads from "#src/features/uploads/server/route";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { trustedOrigins } from "#src/lib/authHelper/auth";
import { prisma } from "#src/lib/prisma-helper";
import { registerOpenApiDocs } from "#src/openapi";

const app = new Hono().basePath("/api");

// Request logging.
app.use(logger());

// CORS — allow the trusted browser origins to send credentialed requests.
// (React Native talks to the API directly and is unaffected by CORS.)
app.use(
  "*",
  cors({
    origin: trustedOrigins,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

// Catch unhandled errors (e.g. Prisma/DB failures) — log server-side, never
// leak internals to the client.
app.onError((err, c) => {
  console.error(err);
  return apiJson(c, { error: "Internal server error" }, 500);
});

// Health check — GET /api/health.
app.get("/health", (c) => apiJson(c, { status: "ok", service: "audiobook-backend" }));

// Readiness probe � GET /api/ready. 200 only when the database answers.
app.get("/ready", async (c) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return apiJson(c, { status: "ready" });
  } catch (err) {
    console.error("readiness check failed", err);
    return apiJson(c, { error: "unavailable", code: "UNAVAILABLE" }, 503);
  }
});

// API docs — Swagger UI at /api/docs, raw spec at /api/openapi.json.
registerOpenApiDocs(app);

// App routes.
const routes = app
  .route("/auth", authentication)
  .route("/me", me)
  .route("/admin/books", adminBooks)
  .route("/admin/uploads", uploads)
  .route("/admin/users", adminUsers)
  .route("/admin/imports", adminImports)
  .route("/admin", adminRoles)
  .route("/books", books)
  .route("/bookmarks", bookmarks)
  .route("/chapters", chapters)
  .route("/genres", genres)
  .route("/home", home)
  .route("/library", library)
  .route("/progress", progress)
  .route("/reviews", reviews);

// Exported for a typed hono/client (`hc<AppType>`) in the web/mobile apps.
export type AppType = typeof routes;

export default app;
