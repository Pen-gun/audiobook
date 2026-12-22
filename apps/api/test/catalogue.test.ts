import { prisma } from "#src/lib/prisma-helper";
import { resetDb } from "./helpers/db";
import { createBook, createUser } from "./helpers/factories";
import { request } from "./helpers/request";

beforeEach(resetDb);

async function addGenre(bookId: string, name: string, slug: string) {
  const genre = await prisma.genre.upsert({ where: { slug }, update: {}, create: { name, slug } });
  await prisma.bookGenre.create({ data: { bookId, genreId: genre.id } });
  return genre;
}

describe("GET /api/books", () => {
  it("excludes draft, pending and archived books", async () => {
    const owner = (await createUser()).user.id;
    await createBook({ ownerId: owner, title: "Pub" });
    for (const status of ["DRAFT", "PENDING", "ARCHIVED"] as const) {
      await createBook({ ownerId: owner, status, title: status });
    }
    const res = await request("/api/books");
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((b: any) => b.title)).toEqual(["Pub"]);
  });

  it("paginates with an opaque cursor", async () => {
    const owner = (await createUser()).user.id;
    for (let i = 0; i < 30; i++) await createBook({ ownerId: owner, chapters: 1 });
    const p1 = await request("/api/books?limit=24");
    expect(p1.body.data.items).toHaveLength(24);
    expect(p1.body.data.nextCursor).toEqual(expect.any(String));
    const p2 = await request(`/api/books?limit=24&cursor=${p1.body.data.nextCursor}`);
    expect(p2.body.data.items).toHaveLength(6);
    expect(p2.body.data.nextCursor).toBeNull();
    const ids = new Set([...p1.body.data.items, ...p2.body.data.items].map((b: any) => b.id));
    expect(ids.size).toBe(30);
  });

  it("searches by word and tolerates a typo (trigram)", async () => {
    const owner = (await createUser()).user.id;
    await createBook({ ownerId: owner, title: "Harbor Lights" });
    await createBook({ ownerId: owner, title: "Mountain Echo" });
    const a = await request("/api/books?q=harbor");
    expect(a.body.data.items.map((b: any) => b.title)).toEqual(["Harbor Lights"]);
    const b = await request("/api/books?q=harbr");
    expect(b.body.data.items.map((x: any) => x.title)).toEqual(["Harbor Lights"]);
  });

  it("search with special characters returns 200", async () => {
    const owner = (await createUser()).user.id;
    await createBook({ ownerId: owner, title: "Harbor Lights" });
    for (const q of ["C%2B%2B", "%22harbor", "a%20%26%20b", "%20"]) {
      const res = await request(`/api/books?q=${q}`);
      expect(res.status).toBe(200);
    }
    const blank = await request("/api/books?q=%20");
    expect(blank.body.data.items).toHaveLength(1);
  });

  it("filters by genre and length, sorts by top_rated", async () => {
    const owner = (await createUser()).user.id;
    const fant = await createBook({ ownerId: owner, title: "Fant", totalDurationSec: 3600, ratingAvg: 3, ratingCount: 5 });
    const other = await createBook({ ownerId: owner, title: "Long", totalDurationSec: 4 * 3600, ratingAvg: 4.5, ratingCount: 9 });
    await addGenre(fant.id, "Fantasy", "fantasy");

    const g = await request("/api/books?genre=fantasy");
    expect(g.body.data.items.map((b: any) => b.title)).toEqual(["Fant"]);

    const short = await request("/api/books?length=short");
    expect(short.body.data.items.map((b: any) => b.title)).toEqual(["Fant"]);
    const medium = await request("/api/books?length=medium");
    expect(medium.body.data.items.map((b: any) => b.title)).toEqual(["Long"]);

    const top = await request("/api/books?sort=top_rated");
    expect(top.body.data.items.map((b: any) => b.title)).toEqual(["Long", "Fant"]);
    expect(other.id).toBeDefined();
  });

  it("filters by genre together with q", async () => {
    const owner = (await createUser()).user.id;
    const a = await createBook({ ownerId: owner, title: "Harbor Lights" });
    await createBook({ ownerId: owner, title: "Harbor Dawn" });
    await addGenre(a.id, "Fantasy", "fantasy");
    const res = await request("/api/books?q=harbor&genre=fantasy&sort=relevance");
    expect(res.body.data.items.map((b: any) => b.title)).toEqual(["Harbor Lights"]);
  });
});

describe("GET /api/books/:slug", () => {
  it("404s for a draft", async () => {
    const b = await createBook({ status: "DRAFT", slug: "draft-one" });
    const res = await request(`/api/books/${b.slug}`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("BOOK_NOT_FOUND");
  });

  it("returns ordered chapters, sorted genres and no audio fields", async () => {
    const b = await createBook({ slug: "pub-one", chapters: 3 });
    await addGenre(b.id, "Zeta", "zeta");
    await addGenre(b.id, "Alpha", "alpha");
    const res = await request("/api/books/pub-one");
    expect(res.status).toBe(200);
    expect(res.body.data.book.chapters.map((c: any) => c.order)).toEqual([1, 2, 3]);
    expect(res.body.data.book.genres.map((g: any) => g.name)).toEqual(["Alpha", "Zeta"]);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain("audioKey");
    expect(raw).not.toContain("externalAudioUrl");
  });
});

describe("GET /api/home", () => {
  it("anonymous gets empty continueListening", async () => {
    await createBook({});
    const res = await request("/api/home");
    expect(res.status).toBe(200);
    expect(res.body.data.continueListening).toEqual([]);
    expect(res.body.data.newReleases).toHaveLength(1);
  });

  it("signed in with progress sees the book; completed is excluded", async () => {
    const { user, cookie } = await createUser();
    const b = await createBook({ title: "Resume" });
    const done = await createBook({ title: "Done" });
    await prisma.progress.create({ data: { userId: user.id, bookId: b.id, chapterId: b.chapters[0]!.id, positionSec: 30 } });
    await prisma.progress.create({
      data: { userId: user.id, bookId: done.id, chapterId: done.chapters[0]!.id, positionSec: 30, completedAt: new Date() },
    });
    const res = await request("/api/home", { cookie });
    const items = res.body.data.continueListening;
    expect(items).toHaveLength(1);
    expect(items[0].book.id).toBe(b.id);
    expect(items[0].available).toBe(true);
    expect(items[0].positionSec).toBe(30);
  });

  it("topRated excludes books with fewer than 3 ratings; genreRows lists genres", async () => {
    const owner = (await createUser()).user.id;
    await createBook({ ownerId: owner, title: "Two", ratingAvg: 5, ratingCount: 2 });
    const three = await createBook({ ownerId: owner, title: "Three", ratingAvg: 4, ratingCount: 3 });
    await addGenre(three.id, "Mystery", "mystery");
    await prisma.genre.create({ data: { name: "Empty", slug: "empty" } });
    const res = await request("/api/home");
    expect(res.body.data.topRated.map((b: any) => b.title)).toEqual(["Three"]);
    expect(res.body.data.genreRows).toHaveLength(1);
    expect(res.body.data.genreRows[0].genre.slug).toBe("mystery");
    expect(res.body.data.genreRows[0].books).toHaveLength(1);
  });
});

describe("genres", () => {
  it("lists only genres with published books, ?all=1 lists all", async () => {
    const b = await createBook({});
    const d = await createBook({ status: "DRAFT" });
    await addGenre(b.id, "Fantasy", "fantasy");
    await addGenre(d.id, "Horror", "horror");
    const res = await request("/api/genres");
    expect(res.body.data.genres.map((g: any) => [g.slug, g.bookCount])).toEqual([["fantasy", 1]]);
    const all = await request("/api/genres?all=1");
    expect(all.body.data.genres.map((g: any) => [g.slug, g.bookCount])).toEqual([["fantasy", 1], ["horror", 0]]);
  });

  it("POST is forbidden for a listener, works for super admin, 409 on duplicate", async () => {
    const listener = await createUser({ roles: ["listener"] });
    const denied = await request("/api/genres", { method: "POST", json: { name: "Science Fiction" }, cookie: listener.cookie });
    expect(denied.status).toBe(403);

    const admin = await createUser({ superAdmin: true });
    const ok = await request("/api/genres", { method: "POST", json: { name: "Science Fiction" }, cookie: admin.cookie });
    expect(ok.status).toBe(201);
    expect(ok.body.data.genre.slug).toBe("science-fiction");

    const dup = await request("/api/genres", { method: "POST", json: { name: "Science Fiction" }, cookie: admin.cookie });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("GENRE_EXISTS");
  });

  it("PATCH renames, DELETE removes", async () => {
    const admin = await createUser({ superAdmin: true });
    const g = await prisma.genre.create({ data: { name: "Old", slug: "old" } });
    const patched = await request(`/api/genres/${g.id}`, { method: "PATCH", json: { name: "New Name" }, cookie: admin.cookie });
    expect(patched.status).toBe(200);
    expect(patched.body.data.genre.slug).toBe("new-name");
    const del = await request(`/api/genres/${g.id}`, { method: "DELETE", cookie: admin.cookie });
    expect(del.status).toBe(204);
    const again = await request(`/api/genres/${g.id}`, { method: "DELETE", cookie: admin.cookie });
    expect(again.status).toBe(404);
  });
});
