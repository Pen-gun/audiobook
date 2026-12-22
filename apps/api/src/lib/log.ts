import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

/** Writes one JSON line to stdout: { time, level, event, ...fields }. */
export function log(level: Level, event: string, fields: Fields = {}): void {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }));
}

/** Request id set by hono/request-id, if any. */
export const requestIdOf = (c: Context): string | undefined => c.get("requestId" as never);

/** Signed-in user id, if a session was resolved for this request. */
export const userIdOf = (c: Context): string | undefined =>
  (c.get("session" as never) as { user?: { id?: string } } | null | undefined)?.user?.id;

/** Error details for a log line. */
export function errorFields(err: unknown): Fields {
  if (err instanceof Error) return { error: `${err.name}: ${err.message}`, stack: err.stack };
  return { error: String(err) };
}

/** One line per privileged admin mutation (audit trail). */
export function auditLog(c: Context, event: string, fields: Fields): void {
  log("info", event, { requestId: requestIdOf(c), actorId: userIdOf(c), ...fields });
}

/**
 * Access log: method, path (never the query string, which can carry tokens such
 * as /api/auth/verify-email?token=...), status, duration and request id.
 */
export const requestLogger = createMiddleware(async (c, next) => {
  const start = performance.now();
  await next();
  log(c.res.status >= 500 ? "error" : "info", "http.request", {
    requestId: requestIdOf(c),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs: Math.round(performance.now() - start),
  });
});
