import app from "#src/app";
import { prisma } from "#src/lib/prisma-helper";
import { rateLimit } from "#src/lib/rate-limit";
import { resetDb } from "./helpers/db";
import { createBook, createUser } from "./helpers/factories";
import { request } from "./helpers/request";

beforeEach(resetDb);
afterEach(() => rateLimit.disableForTest());

describe("malformed JSON", () => {
  it("a POST with a bad JSON body -> 400 envelope, not 500", async () => {
    const admin = await createUser({ superAdmin: true });
    const res = await app.request("/api/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: admin.cookie, Origin: "http://localhost:3001" },
      body: "{bad json",
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { message: string };
    expect(body).toMatchObject({ success: false, statusCode: 400, data: null });
    expect(body.message).toMatch(/json/i);
  });
});

describe("cursor cap", () => {
  it("a huge offset cursor is treated as invalid (first page), not a 500", async () => {
    await createBook({ status: "PUBLISHED" });
    const cursor = Buffer.from(JSON.stringify({ o: 1e21 })).toString("base64url");
    const res = await request(`/api/books?cursor=${cursor}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
  });
});

describe("zero-duration chapters", () => {
  const put = (bookId: string, chapterId: string, positionSec: number, cookie: string) =>
    request(`/api/progress/${bookId}`, { method: "PUT", json: { chapterId, positionSec }, cookie });

  it("does not clamp the position to a 0 s duration and never marks finished", async () => {
    const { cookie } = await createUser();
    const book = await createBook({ chapters: 1, totalDurationSec: 0 });
    const ch = book.chapters[0]!;
    await prisma.chapter.update({ where: { id: ch.id }, data: { durationSec: 0 } });
    const res = await put(book.id, ch.id, 125, cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.progress.positionSec).toBe(125);
    expect(res.body.data.progress.completedAt).toBeNull();
  });

  it("not finished when the book's total duration is unknown (0)", async () => {
    const { cookie } = await createUser();
    const book = await createBook({ chapters: 1, totalDurationSec: 0 });
    const res = await put(book.id, book.chapters[0]!.id, 600, cookie);
    expect(res.body.data.progress.completedAt).toBeNull();
  });

  it("a short last chapter is not finished at its start, only near its end", async () => {
    const { cookie } = await createUser();
    const book = await createBook({ chapters: 1, totalDurationSec: 20 });
    const ch = book.chapters[0]!;
    await prisma.chapter.update({ where: { id: ch.id }, data: { durationSec: 20 } });
    expect((await put(book.id, ch.id, 1, cookie)).body.data.progress.completedAt).toBeNull();
    expect((await put(book.id, ch.id, 20, cookie)).body.data.progress.completedAt).not.toBeNull();
  });
});

describe("PATCH clears optional book fields", () => {
  it("{ narrator: null } clears it; long narrator/language are rejected", async () => {
    const author = await createUser({ roles: ["author"] });
    const book = await createBook({ ownerId: author.user.id, status: "DRAFT", narrator: "N", publishedYear: 1900, description: "d" });
    const res = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      json: { narrator: null, publishedYear: null, description: null },
      cookie: author.cookie,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.book).toMatchObject({ narrator: null, publishedYear: null, description: null });

    const long = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      json: { narrator: "x".repeat(201) },
      cookie: author.cookie,
    });
    expect(long.status).toBe(400);
    const lang = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      json: { language: "x".repeat(36) },
      cookie: author.cookie,
    });
    expect(lang.status).toBe(400);
  });
});

describe("search default sort", () => {
  it("with q and no sort, orders by relevance; an explicit sort still wins", async () => {
    const titleHit = await createBook({ title: "Harbor Nights", createdAt: new Date("2020-01-01") });
    const descHit = await createBook({
      title: "Quiet Waters",
      description: "A story set near a harbor.",
      createdAt: new Date("2024-01-01"),
    });
    const ids = (r: { body: { data: { items: { id: string }[] } } }) => r.body.data.items.map((b) => b.id);
    expect(ids(await request("/api/books?q=harbor"))).toEqual([titleHit.id, descHit.id]);
    expect(ids(await request("/api/books?q=harbor&sort=newest"))).toEqual([descHit.id, titleHit.id]);
    // Without q the default is still newest.
    expect(ids(await request("/api/books"))).toEqual([descHit.id, titleHit.id]);
  });
});

describe("moderator review deletes", () => {
  it("are not throttled by the listener write limiter", async () => {
    rateLimit.enableForTest();
    const moderator = await createUser({ roles: ["moderator"] });
    const book = await createBook();
    const ids: string[] = [];
    for (let i = 0; i < 11; i++) {
      const u = await createUser();
      const r = await prisma.review.create({ data: { userId: u.user.id, bookId: book.id, rating: 4 } });
      ids.push(r.id);
    }
    for (const id of ids) {
      const res = await request(`/api/reviews/id/${id}`, { method: "DELETE", cookie: moderator.cookie });
      expect(res.status).toBe(204);
    }
  });
});

describe("role names", () => {
  it('a blank name ("   ") -> 400; names are trimmed', async () => {
    const admin = await createUser({ superAdmin: true });
    const blank = await request("/api/admin/roles", {
      method: "POST",
      json: { name: "   ", permissionKeys: [] },
      cookie: admin.cookie,
    });
    expect(blank.status).toBe(400);
    const padded = await request("/api/admin/roles", {
      method: "POST",
      json: { name: "  Editor  ", permissionKeys: [] },
      cookie: admin.cookie,
    });
    expect(padded.status).toBe(201);
    expect(padded.body.data.role.name).toBe("Editor");
  });
});
