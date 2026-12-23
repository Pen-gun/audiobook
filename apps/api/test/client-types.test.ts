import type {
  AdminBook,
  AdminBookListItem,
  AdminRole,
  AdminUser,
  Bookmark,
  Genre,
  HomeData,
  ImportJob,
  LibraryItemDto,
  LibrivoxSearchResult,
  Me,
  Paginated,
  PermissionInfo,
  Permissions,
  PresignResult,
  ProgressItem,
  ProgressRow,
  ReviewDto,
  StreamUrl,
} from "@audiobook/shared";
import { Hono } from "hono";
import { hc, type InferResponseType } from "hono/client";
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

type Data<F extends (...args: never[]) => Promise<{ json: () => Promise<unknown> }>> = Success<Json<F>>["data"];
const api = client.api;

describe("response DTOs match the client-inferred data", () => {
  it("me", () => {
    expectTypeOf<Data<typeof api.me.$get>>().toEqualTypeOf<Me>();
    expectTypeOf<Data<typeof api.me.permissions.$get>>().toEqualTypeOf<Permissions>();
  });
  it("reviews and library", () => {
    expectTypeOf<Data<typeof api.reviews.$get>>().toEqualTypeOf<Paginated<ReviewDto>>();
    // One route serves every shelf, so the client sees the union of both page shapes.
    expectTypeOf<Data<typeof api.library.$get>>().toEqualTypeOf<
      Paginated<LibraryItemDto> | Paginated<ProgressItem>
    >();
  });
  it("bookmarks, progress, stream", () => {
    expectTypeOf<Data<typeof api.bookmarks.$get>>().toEqualTypeOf<{ bookmarks: Bookmark[] }>();
    expectTypeOf<Data<(typeof api.progress)[":bookId"]["$get"]>>().toEqualTypeOf<{ progress: ProgressRow | null }>();
    expectTypeOf<Data<(typeof api.chapters)[":id"]["stream"]["$get"]>>().toEqualTypeOf<StreamUrl>();
  });
  it("genres and home", () => {
    expectTypeOf<Data<typeof api.genres.$get>>().toEqualTypeOf<{ genres: Genre[] }>();
    expectTypeOf<Data<typeof api.home.$get>>().toEqualTypeOf<HomeData>();
  });
  it("admin", () => {
    expectTypeOf<Data<(typeof api.admin.books)[":id"]["$get"]>>().toEqualTypeOf<{ book: AdminBook }>();
    expectTypeOf<Data<typeof api.admin.books.$get>>().toEqualTypeOf<Paginated<AdminBookListItem>>();
    expectTypeOf<Data<(typeof api.admin.users)[":id"]["$get"]>>().toEqualTypeOf<{ user: AdminUser }>();
    expectTypeOf<Data<typeof api.admin.roles.$get>>().toEqualTypeOf<{ roles: AdminRole[] }>();
    expectTypeOf<Data<typeof api.admin.permissions.$get>>().toEqualTypeOf<{ permissions: PermissionInfo[] }>();
  });
  it("imports and uploads", () => {
    expectTypeOf<Data<typeof api.admin.imports.search.$get>>().toEqualTypeOf<{ results: LibrivoxSearchResult[] }>();
    expectTypeOf<Data<(typeof api.admin.imports)[":id"]["$get"]>>().toEqualTypeOf<{ job: ImportJob }>();
    expectTypeOf<Data<typeof api.admin.uploads.presign.$post>>().toEqualTypeOf<PresignResult>();
  });
});

describe("rpc client types", () => {
  it("book detail data", () => {
    expectTypeOf<BookDetail["data"]["book"]["slug"]>().toEqualTypeOf<string>();
    expectTypeOf<BookDetail["data"]["book"]["chapters"][number]["durationSec"]>().toEqualTypeOf<number>();
  });

  it("paginated list", () => {
    expectTypeOf<BookList["data"]["items"][number]["title"]>().toEqualTypeOf<string>();
    expectTypeOf<BookList["data"]["nextCursor"]>().toEqualTypeOf<string | null>();
  });

  it("book detail success data is exactly the book", () => {
    expectTypeOf<BookDetail["data"]>().toEqualTypeOf<{ book: BookDetail["data"]["book"] }>();
  });

  it("InferResponseType is not never and narrows by status", () => {
    type Res = InferResponseType<(typeof api.books)[":slug"]["$get"]>;
    expectTypeOf<Res>().not.toBeNever();
    type Ok = InferResponseType<(typeof api.books)[":slug"]["$get"], 200>;
    expectTypeOf<Ok["data"]>().toEqualTypeOf<{ book: BookDetail["data"]["book"] }>();
  });

  it("error envelope has an optional code", () => {
    type Err = Exclude<Json<(typeof client.api.books)[":slug"]["$get"]>, { success: true }>;
    expectTypeOf<Err["code"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Err["success"]>().toEqualTypeOf<false>();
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
