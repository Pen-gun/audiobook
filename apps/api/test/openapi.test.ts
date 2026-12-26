import { Hono } from "hono";
import { registerOpenApiDocs } from "#src/openapi";
import { request } from "./helpers/request";

describe("API docs in production", () => {
  it("are not served", async () => {
    const app = new Hono();
    registerOpenApiDocs(app, "production");
    expect((await app.request("/openapi.json")).status).toBe(404);
    expect((await app.request("/docs")).status).toBe(404);
  });
});

describe("GET /api/openapi.json", () => {
  it("documents the current routes and drops the stale ones", async () => {
    const res = await request("/api/openapi.json");
    expect(res.status).toBe(200);
    const paths = res.body.paths as Record<string, Record<string, any>>;
    for (const p of [
      "/api/ready",
      "/api/chapters/{id}/stream",
      "/api/admin/books/{id}/chapters/order",
      "/api/admin/imports",
      "/api/me/permissions",
      "/api/books/{slug}",
      "/api/admin/roles/{id}",
      "/api/admin/chapters/{id}/stream",
    ]) {
      expect(paths[p], p).toBeDefined();
    }
    expect(paths["/api/books/{id}"]).toBeUndefined();
    expect(paths["/api/admin/imports"]!.post!.security).toEqual([{ sessionCookie: [] }]);
    expect(paths["/api/admin/imports"]!.post!.description).toContain("book:import");
    expect(paths["/api/admin/imports"]!.post!.requestBody).toBeDefined();
  });
});
