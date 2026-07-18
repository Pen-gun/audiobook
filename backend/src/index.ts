import "./lib/env";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import { auth, trustedOrigins } from "./lib/auth";
import books from "./features/books/server/route";
import chapters from "./features/chapters/server/route";
import progress from "./features/progress/server/route";

const app = new Hono();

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
  return c.json({ error: "Internal server error" }, 500);
});

// Health check.
app.get("/", (c) => c.json({ status: "ok", service: "audiobook-backend" }));

// Better Auth — handles /api/auth/sign-up/email, /sign-in/email, /get-session, etc.
app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// App routes.
const routes = app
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
