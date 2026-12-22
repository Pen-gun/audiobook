import { Hono } from "hono";

import { auth } from "#src/lib/authHelper/auth";

// Better Auth catch-all — handles /api/auth/sign-up/email, /sign-in/email,
// /get-session, /sign-out, etc. (mounted at /auth under the /api base path).
const app = new Hono().all("/*", (c) => auth.handler(c.req.raw));

export default app;
