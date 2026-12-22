import { prisma } from "#src/lib/prisma-helper";
import { rateLimit } from "#src/lib/rate-limit";
import { resetDb } from "./helpers/db";
import { createBook, createUser } from "./helpers/factories";
import { request } from "./helpers/request";

beforeEach(resetDb);
afterEach(() => rateLimit.disableForTest());

describe("library", () => {
  it("save and unsave are idempotent", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    for (let i = 0; i < 2; i++) {
      const res = await request(`/api/library/${book.id}`, { method: "PUT", cookie });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ saved: true });
    }
    expect((await request(`/api/library/${book.id}`, { cookie })).body.data).toEqual({ saved: true });
    expect(await prisma.libraryItem.count()).toBe(1);
    for (let i = 0; i < 2; i++) {
      const res = await request(`/api/library/${book.id}`, { method: "DELETE", cookie });
      expect(res.status).toBe(204);
    }
    expect((await request(`/api/library/${book.id}`, { cookie })).body.data).toEqual({ saved: false });
  });

  it("saving an unpublished or unknown book -> 404 BOOK_NOT_FOUND", async () => {
    const { cookie } = await createUser();
    const archived = await createBook({ status: "ARCHIVED" });
    for (const id of [archived.id, "nope"]) {
      const res = await request(`/api/library/${id}`, { method: "PUT", cookie });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("BOOK_NOT_FOUND");
    }
  });

  it("anonymous -> 401", async () => {
    const res = await request("/api/library?shelf=saved");
    expect(res.status).toBe(401);
  });

  it("saved shelf lists the book, newest first", async () => {
    const { cookie } = await createUser();
    const a = await createBook();
    const b = await createBook();
    await request(`/api/library/${a.id}`, { method: "PUT", cookie });
    await request(`/api/library/${b.id}`, { method: "PUT", cookie });
    const res = await request("/api/library?shelf=saved", { cookie });
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((i: any) => i.book.id)).toEqual([b.id, a.id]);
    expect(res.body.data.items[0].available).toBe(true);
    expect(res.body.data.nextCursor).toBeNull();
  });

  it("saved shelf paginates", async () => {
    const { cookie } = await createUser();
    for (let i = 0; i < 3; i++) {
      const b = await createBook();
      await request(`/api/library/${b.id}`, { method: "PUT", cookie });
    }
    const p1 = await request("/api/library?shelf=saved&limit=2", { cookie });
    expect(p1.body.data.items).toHaveLength(2);
    expect(p1.body.data.nextCursor).not.toBeNull();
    const p2 = await request(`/api/library?shelf=saved&limit=2&cursor=${p1.body.data.nextCursor}`, { cookie });
    expect(p2.body.data.items).toHaveLength(1);
    expect(p2.body.data.nextCursor).toBeNull();
  });

  it("archived saved book stays with available: false", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    await request(`/api/library/${book.id}`, { method: "PUT", cookie });
    await prisma.book.update({ where: { id: book.id }, data: { status: "ARCHIVED" } });
    const res = await request("/api/library?shelf=saved", { cookie });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].available).toBe(false);
  });

  it("in_progress and finished shelves delegate to progress", async () => {
    const { user, cookie } = await createUser();
    const book = await createBook();
    const ch = book.chapters[0]!;
    await prisma.progress.create({
      data: { userId: user.id, bookId: book.id, chapterId: ch.id, positionSec: 5 },
    });
    const ip = await request("/api/library?shelf=in_progress", { cookie });
    expect(ip.body.data.items).toHaveLength(1);
    expect(ip.body.data.items[0].book.id).toBe(book.id);
    const fin = await request("/api/library?shelf=finished", { cookie });
    expect(fin.body.data.items).toHaveLength(0);
  });
});

describe("reviews", () => {
  const put = (bookId: string, cookie: string, rating: number, body?: string) =>
    request(`/api/reviews/${bookId}`, { method: "PUT", cookie, json: { rating, body } });
  const rating = (id: string) =>
    prisma.book.findUniqueOrThrow({ where: { id }, select: { ratingAvg: true, ratingCount: true } });

  it("aggregates ratings across users", async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const book = await createBook();
    expect((await put(book.id, u1.cookie, 5)).status).toBe(200);
    await put(book.id, u2.cookie, 2);
    expect(await rating(book.id)).toEqual({ ratingAvg: 3.5, ratingCount: 2 });
  });

  it("second PUT updates instead of duplicating and changes the average", async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const book = await createBook();
    await put(book.id, u1.cookie, 5);
    await put(book.id, u2.cookie, 2);
    const res = await put(book.id, u2.cookie, 4, "better");
    expect(res.body.data.review.rating).toBe(4);
    expect(await prisma.review.count()).toBe(2);
    expect(await rating(book.id)).toEqual({ ratingAvg: 4.5, ratingCount: 2 });
  });

  it("rounds to 2 dp", async () => {
    const book = await createBook();
    for (const r of [5, 5, 4]) await put(book.id, (await createUser()).cookie, r);
    expect((await rating(book.id)).ratingAvg).toBe(4.67);
  });

  it("deleting your own review updates the aggregate; none -> 404", async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const book = await createBook();
    await put(book.id, u1.cookie, 5);
    await put(book.id, u2.cookie, 2);
    const del = await request(`/api/reviews/${book.id}`, { method: "DELETE", cookie: u2.cookie });
    expect(del.status).toBe(204);
    expect(await rating(book.id)).toEqual({ ratingAvg: 5, ratingCount: 1 });
    await request(`/api/reviews/${book.id}`, { method: "DELETE", cookie: u1.cookie });
    expect(await rating(book.id)).toEqual({ ratingAvg: 0, ratingCount: 0 });
    const again = await request(`/api/reviews/${book.id}`, { method: "DELETE", cookie: u1.cookie });
    expect(again.status).toBe(404);
    expect(again.body.code).toBe("REVIEW_NOT_FOUND");
  });

  it("moderator deletes another user's review; listener -> 403", async () => {
    const author = await createUser();
    const mod = await createUser({ roles: ["moderator"] });
    const other = await createUser();
    const book = await createBook();
    await put(book.id, author.cookie, 3);
    const review = await prisma.review.findFirstOrThrow();
    const denied = await request(`/api/reviews/id/${review.id}`, { method: "DELETE", cookie: other.cookie });
    expect(denied.status).toBe(403);
    const ok = await request(`/api/reviews/id/${review.id}`, { method: "DELETE", cookie: mod.cookie });
    expect(ok.status).toBe(204);
    expect(await rating(book.id)).toEqual({ ratingAvg: 0, ratingCount: 0 });
    const missing = await request(`/api/reviews/id/${review.id}`, { method: "DELETE", cookie: mod.cookie });
    expect(missing.status).toBe(404);
  });

  it("reviewing an unpublished book -> 404", async () => {
    const { cookie } = await createUser();
    const book = await createBook({ status: "ARCHIVED" });
    const res = await put(book.id, cookie, 4);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("BOOK_NOT_FOUND");
  });

  it("validates rating", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    expect((await put(book.id, cookie, 6)).status).toBe(400);
  });

  it("lists reviews publicly, newest first, with user info; mine returns own or null", async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    const book = await createBook();
    await put(book.id, u1.cookie, 5, "first");
    await put(book.id, u2.cookie, 2, "second");
    const res = await request(`/api/reviews?bookId=${book.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((r: any) => r.body)).toEqual(["second", "first"]);
    expect(Object.keys(res.body.data.items[0].user).sort()).toEqual(["id", "image", "name"]);
    const mine = await request(`/api/reviews/mine/${book.id}`, { cookie: u1.cookie });
    expect(mine.body.data.review.rating).toBe(5);
    const none = await request(`/api/reviews/mine/${(await createBook()).id}`, { cookie: u1.cookie });
    expect(none.body.data.review).toBeNull();
  });

  it("list requires bookId and a published book", async () => {
    expect((await request("/api/reviews")).status).toBe(400);
    const archived = await createBook({ status: "ARCHIVED" });
    expect((await request(`/api/reviews?bookId=${archived.id}`)).status).toBe(404);
  });

  it("concurrent reviews from different users keep the aggregate consistent", async () => {
    const u1 = await createUser();
    const u2 = await createUser();
    for (let round = 0; round < 10; round++) {
      const book = await createBook();
      await Promise.all([put(book.id, u1.cookie, 5), put(book.id, u2.cookie, 1)]);
      expect(await rating(book.id)).toEqual({ ratingAvg: 3, ratingCount: 2 });
    }
  });

  it("rate limit (opt-in) returns 429 on the 11th write", async () => {
    rateLimit.enableForTest();
    const { cookie } = await createUser();
    const book = await createBook();
    for (let i = 0; i < 10; i++) expect((await put(book.id, cookie, 3)).status).toBe(200);
    const res = await put(book.id, cookie, 3);
    expect(res.status).toBe(429);
    expect(res.body.code).toBe("RATE_LIMITED");
  });

  it("rate limit is off by default in tests", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    for (let i = 0; i < 12; i++) expect((await put(book.id, cookie, 3)).status).toBe(200);
  });
});
