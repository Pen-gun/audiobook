import "@/lib/env";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import authentication from "@/features/auth/server/route";
import books from "@/features/books/server/route";
import chapters from "@/features/chapters/server/route";
import progress from "@/features/progress/server/route";
import { apiJson } from "@/lib/apiHelper/api-response";
import { trustedOrigins } from "@/lib/authHelper/auth";
import { registerOpenApiDocs } from "./openapi";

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

// API docs — Swagger UI at /api/docs, raw spec at /api/openapi.json.
registerOpenApiDocs(app);

// App routes.
const routes = app
  .route("/auth", authentication)
  .route("/books", books)
  .route("/chapters", chapters)
  .route("/progress", progress);

// Exported for a typed hono/client (`hc<AppType>`) in the web/mobile apps.
export type AppType = typeof routes;

const port = Number(process.env.PORT) || 3000;

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎧 Audiobook backend running on http://localhost:${info.port}`);
});

// Graceful shutdown (per Hono Node.js docs) — lets Docker stop the container
// cleanly instead of killing in-flight requests.
process.on("SIGINT", () => {
  server.close();
  process.exit(0);
});
process.on("SIGTERM", () => {
  server.close((err) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    process.exit(0);
  });
});
