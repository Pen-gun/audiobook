import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { apiJson } from "#src/lib/apiHelper/api-response";

type Bucket = { count: number; resetAt: number };

const store = new Map<string, Bucket>();
let forcedOn = false;

const isActive = () => process.env.NODE_ENV !== "test" || forcedOn;

/**
 * In-memory fixed-window limiter (per process). `key` must be computable when
 * the middleware runs, so mount it after authMiddleware for per-user keys.
 * Disabled under NODE_ENV=test unless `rateLimit.enableForTest()` was called.
 */
export function rateLimit(opts: { key: (c: Context<any, any, any>) => string; max: number; windowSec: number }) {
  return createMiddleware(async (c, next) => {
    if (!isActive()) return next();
    const now = Date.now();
    const key = opts.key(c);
    let bucket = store.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + opts.windowSec * 1000 };
      store.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > opts.max) {
      c.header("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return apiJson(c, { error: "Too many requests", code: "RATE_LIMITED" }, 429);
    }
    return next();
  });
}

/** Test-only: turn limiting on despite NODE_ENV=test (clears the store). */
rateLimit.enableForTest = () => {
  forcedOn = true;
  store.clear();
};
/** Test-only: turn the opt-in off again and clear all counters. */
rateLimit.disableForTest = () => {
  forcedOn = false;
  store.clear();
};
