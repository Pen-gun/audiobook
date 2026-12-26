import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";

import adminRoles from "#src/features/admin-roles/server/route";
import adminUsers from "#src/features/admin-users/server/route";
import adminImports from "#src/features/imports/server/route";
import adminBooks from "#src/features/admin-books/server/route";
import adminChapters from "#src/features/admin-chapters/server/route";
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
import { errorFields, log, requestIdOf, requestLogger, userIdOf } from "#src/lib/log";
import { prisma } from "#src/lib/prisma-helper";
import { registerOpenApiDocs } from "#src/openapi";

const app = new Hono().basePath("/api");

// Request id (X-Request-Id: echoed when the client sends a sane one, else a UUID)
// and JSON access logs without query strings.
app.use(requestId());
app.use(requestLogger);

// CORS — allow the trusted browser origins to send credentialed requests.
// (React Native talks to the API directly and is unaffected by CORS.)
app.use(
  "*",
  cors({
    origin: trustedOrigins,
    allowHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposeHeaders: ["X-Request-Id"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

// The API takes only small JSON bodies (files go straight to S3 via presigned URLs),
// so cap every body before a handler (or Better Auth) buffers it into memory.
app.use(
  "*",
  bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => apiJson(c, { error: "Request body too large", code: "PAYLOAD_TOO_LARGE" }, 413),
  })
);

// Catch unhandled errors (e.g. Prisma/DB failures) — log server-side, never
// leak internals to the client.
app.onError((err, c) => {
  // Client errors raised by Hono itself (e.g. 400 "Malformed JSON in request body").
  if (err instanceof HTTPException && err.status < 500) {
    return apiJson(c, { error: err.message || "Bad request" }, err.status);
  }
  log("error", "http.error", {
    requestId: requestIdOf(c),
    method: c.req.method,
    path: c.req.path,
    userId: userIdOf(c),
    ...errorFields(err),
  });
  return apiJson(c, { error: "Internal server error" }, 500);
});

// Health check — GET /api/health.
app.get("/health", (c) => apiJson(c, { status: "ok", service: "audiobook-api" }));

// Readiness probe — GET /api/ready. 200 only when the database answers.
app.get("/ready", async (c) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return apiJson(c, { status: "ready" });
  } catch (err) {
    log("error", "ready.failed", { requestId: requestIdOf(c), ...errorFields(err) });
    return apiJson(c, { error: "unavailable", code: "UNAVAILABLE" }, 503);
  }
});

// API docs — Swagger UI at /api/docs, raw spec at /api/openapi.json. Development only.
registerOpenApiDocs(app);

// App routes.
const routes = app
  .route("/auth", authentication)
  .route("/me", me)
  .route("/admin/books", adminBooks)
  .route("/admin/chapters", adminChapters)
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
