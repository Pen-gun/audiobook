import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

// These assertions read Next-internal response headers (x-middleware-*), which may change between
// releases. The e2e signed-out `returnTo` test (e2e/admin-shell.spec.ts) is the real guard.
describe("proxy", () => {
  it("sets x-pathname with search on the forwarded request headers", () => {
    const res = proxy(new NextRequest("http://localhost:3001/admin/books?status=DRAFT"));
    // NextResponse.next({ request: { headers } }) exposes the override headers on the response.
    expect(res.headers.get("x-middleware-override-headers")).toContain("x-pathname");
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/admin/books?status=DRAFT");
  });
  it("matches only /admin routes", () => {
    expect(config.matcher).toBe("/admin/:path*");
  });
});
