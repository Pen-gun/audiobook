import "dotenv/config";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";

import { auth, trustedOrigins } from "./lib/auth";
import books from "./features/books/server/route";
import chapters from "./features/chapters/server/route";
import progress from "./features/progress/server/route";

const app = new Hono();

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

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎧 Audiobook backend running on http://localhost:${info.port}`);
});
