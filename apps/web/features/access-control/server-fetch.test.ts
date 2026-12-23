import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-error";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

vi.mock("server-only", () => ({}));
const cookie = vi.hoisted(() => ({ value: "a=1" as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookie.value ? { cookie: cookie.value } : {}),
}));

import { serverFetchApi } from "@/lib/server/fetch-api";
import { getServerMe } from "@/lib/server/session";

beforeEach(() => {
  cookie.value = "a=1";
});

describe("serverFetchApi", () => {
  it("forwards the cookie and unwraps data", async () => {
    let seen: string | null = null;
    server.use(
      http.get(`${API}/x`, ({ request }) => {
        seen = request.headers.get("cookie");
        return ok({ n: 1 });
      }),
    );
    await expect(serverFetchApi<{ n: number }>("/api/x")).resolves.toEqual({ n: 1 });
    expect(seen).toBe("a=1");
  });

  it("throws ApiError with status and code", async () => {
    server.use(http.get(`${API}/books/zz`, () => fail(404, "Book not found", "BOOK_NOT_FOUND")));
    const err = await serverFetchApi("/api/books/zz").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: "BOOK_NOT_FOUND", message: "Book not found" });
  });
});

describe("getServerMe", () => {
  it("returns the user", async () => {
    server.use(http.get(`${API}/me`, () => ok({ id: "u1" })));
    await expect(getServerMe()).resolves.toEqual({ id: "u1" });
  });

  it("returns null on 401, 403 and 500", async () => {
    for (const s of [401, 403, 500]) {
      server.use(http.get(`${API}/me`, () => fail(s, "x")));
      await expect(getServerMe()).resolves.toBeNull();
    }
  });

  it("returns null on network failure", async () => {
    server.use(http.get(`${API}/me`, () => Response.error()));
    await expect(getServerMe()).resolves.toBeNull();
  });
});
