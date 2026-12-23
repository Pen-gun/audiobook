import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { client } from "./rpc";
import { unwrap, unwrapVoid } from "./unwrap";

describe("unwrap", () => {
  it("returns data", async () => {
    server.use(http.get(`${API}/books/x`, () => ok({ book: { id: "1" } })));
    const data = await unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }));
    expect(data).toEqual({ book: { id: "1" } });
  });

  it("throws ApiError", async () => {
    server.use(http.get(`${API}/books/x`, () => fail(403, "Verify your email to listen", "EMAIL_NOT_VERIFIED")));
    await expect(unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }))).rejects.toMatchObject({
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: "Verify your email to listen",
    });
  });

  it("handles non-json body", async () => {
    server.use(http.get(`${API}/books/x`, () => new HttpResponse("<html>", { status: 502 })));
    await expect(unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }))).rejects.toMatchObject({
      status: 502,
      message: "Something went wrong",
    });
  });

  it("maps network failure", async () => {
    server.use(http.get(`${API}/books/x`, () => HttpResponse.error()));
    await expect(unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }))).rejects.toMatchObject({
      status: 0,
      message: "You seem to be offline. Check your connection and try again.",
    });
  });

  it("unwrapVoid accepts 204", async () => {
    server.use(http.delete(`${API}/library/b1`, () => new HttpResponse(null, { status: 204 })));
    await expect(unwrapVoid(client.api.library[":bookId"].$delete({ param: { bookId: "b1" } }))).resolves.toBeUndefined();
  });
});
