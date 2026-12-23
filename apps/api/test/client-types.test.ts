import { Hono } from "hono";
import { hc } from "hono/client";
import type { AppType } from "#src/app";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { request } from "./helpers/request";

const client = hc<AppType>("http://localhost");

type Success<T> = Extract<T, { success: true }>;
type Json<F extends (...args: never[]) => Promise<{ json: () => Promise<unknown> }>> = Awaited<
  ReturnType<Awaited<ReturnType<F>>["json"]>
>;

type BookDetail = Success<Json<(typeof client.api.books)[":slug"]["$get"]>>;
type BookList = Success<Json<typeof client.api.books.$get>>;

const tmp = new Hono().get("/empty", (c) => apiJson(c, {}));
const tmpClient = hc<typeof tmp>("http://localhost");
type Empty = Success<Json<typeof tmpClient.empty.$get>>;

describe("rpc client types", () => {
  it("book detail data", () => {
    expectTypeOf<BookDetail["data"]["book"]["slug"]>().toEqualTypeOf<string>();
    expectTypeOf<BookDetail["data"]["book"]["chapters"][number]["durationSec"]>().toEqualTypeOf<number>();
  });

  it("paginated list", () => {
    expectTypeOf<BookList["data"]["items"][number]["title"]>().toEqualTypeOf<string>();
    expectTypeOf<BookList["data"]["nextCursor"]>().toEqualTypeOf<string | null>();
  });

  it("error branch excluded", () => {
    expectTypeOf<BookDetail["data"]>().not.toHaveProperty("error");
  });

  it("empty body is null", () => {
    expectTypeOf<Empty["data"]>().toEqualTypeOf<null>();
  });

  it("runtime envelope unchanged", async () => {
    const res = await request("/api/health");
    expect(res.body).toEqual({
      statusCode: 200,
      data: { status: "ok", service: "audiobook-api" },
      message: "Request successful",
      success: true,
    });
  });
});
