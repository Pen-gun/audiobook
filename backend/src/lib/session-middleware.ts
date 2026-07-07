import { createMiddleware } from "hono/factory";

import { auth } from "./auth";

// Types inferred from the configured Better Auth instance.
type Session = typeof auth.$Infer.Session;
export type SessionUser = Session["user"];

/**
 * Reads the Better Auth session from the incoming request headers (cookie or
 * Bearer token), attaches the authenticated user/session to the Hono context,
 * and returns 401 if there is no valid session.
 *
 * Reuse on any protected route:
 *   app.get("/", sessionMiddleware, (c) => { const user = c.get("user"); ... })
 */
export const sessionMiddleware = createMiddleware<{
  Variables: {
    user: Session["user"];
    session: Session["session"];
  };
}>(async (c, next) => {
  const result = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!result) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", result.user);
  c.set("session", result.session);
  return next();
});
