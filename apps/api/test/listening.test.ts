import { MAX_BOOKMARKS_PER_BOOK } from "#src/features/bookmarks/service";
import { prisma } from "#src/lib/prisma-helper";
import { createBook, createUser } from "./helpers/factories";
import { resetDb } from "./helpers/db";
import { request } from "./helpers/request";

beforeEach(resetDb);

describe("stream", () => {
  it("returns a presigned url for a verified user", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const ch = book.chapters[0]!;
    const res = await request(`/api/chapters/${ch.id}/stream`, { cookie });
    expect(res.status).toBe(200);
    expect(res.body.data.url).toContain(ch.audioKey);
    expect(res.body.data.url).toContain("X-Amz-Expires=3600");
    expect(typeof res.body.data.expiresAt).toBe("string");
  });

  it("unverified -> 403 EMAIL_NOT_VERIFIED", async () => {
    const { cookie } = await createUser({ verified: false });
    const book = await createBook();
    const res = await request(`/api/chapters/${book.chapters[0]!.id}/stream`, { cookie });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("anonymous -> 401", async () => {
    const book = await createBook();
    const res = await request(`/api/chapters/${book.chapters[0]!.id}/stream`);
    expect(res.status).toBe(401);
  });

  it("archived book -> 404 BOOK_UNAVAILABLE", async () => {
    const { cookie } = await createUser();
    const book = await createBook({ status: "ARCHIVED" });
    const res = await request(`/api/chapters/${book.chapters[0]!.id}/stream`, { cookie });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("BOOK_UNAVAILABLE");
  });

  it("external chapter -> expiresAt null", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const ch = book.chapters[0]!;
    await prisma.chapter.update({
      where: { id: ch.id },
      data: { audioKey: null, externalAudioUrl: "https://example.test/a.mp3" },
    });
    const res = await request(`/api/chapters/${ch.id}/stream`, { cookie });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ url: "https://example.test/a.mp3", expiresAt: null });
  });

  it("unknown chapter -> 404 CHAPTER_NOT_FOUND", async () => {
    const { cookie } = await createUser();
    const res = await request(`/api/chapters/nope/stream`, { cookie });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("CHAPTER_NOT_FOUND");
  });
});

describe("progress", () => {
  it("foreign chapter -> 400 CHAPTER_NOT_IN_BOOK", async () => {
    const { cookie } = await createUser();
    const a = await createBook();
    const b = await createBook();
    const res = await request(`/api/progress/${a.id}`, {
      method: "PUT",
      json: { chapterId: b.chapters[0]!.id, positionSec: 10 },
      cookie,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("CHAPTER_NOT_IN_BOOK");
  });

  it("clamps position to chapter duration", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const res = await request(`/api/progress/${book.id}`, {
      method: "PUT",
      json: { chapterId: book.chapters[0]!.id, positionSec: 99999 },
      cookie,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.progress.positionSec).toBe(600);
    expect(res.body.data.progress.completedAt).toBeNull();
  });

  it("completes on last chapter near end and clears on re-listen", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const last = book.chapters[1]!;
    const put = (positionSec: number) =>
      request(`/api/progress/${book.id}`, { method: "PUT", json: { chapterId: last.id, positionSec }, cookie });
    const r1 = await put(580);
    expect(r1.body.data.progress.completedAt).not.toBeNull();
    const r2 = await put(100);
    expect(r2.body.data.progress.completedAt).toBeNull();
  });

  it("GET with none -> { progress: null }", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const res = await request(`/api/progress/${book.id}`, { cookie });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ progress: null });
  });

  it("list keeps archived books with available false; filters by status", async () => {
    const { cookie } = await createUser();
    const book = await createBook();
    const other = await createBook();
    await request(`/api/progress/${book.id}`, {
      method: "PUT",
      json: { chapterId: book.chapters[0]!.id, positionSec: 5 },
      cookie,
    });
    await request(`/api/progress/${other.id}`, {
      method: "PUT",
      json: { chapterId: other.chapters[1]!.id, positionSec: 600 },
      cookie,
    });
    await prisma.book.update({ where: { id: book.id }, data: { status: "ARCHIVED" } });

    const inProg = await request(`/api/progress`, { cookie });
    expect(inProg.status).toBe(200);
    expect(inProg.body.data.items).toHaveLength(1);
    expect(inProg.body.data.items[0].book.id).toBe(book.id);
    expect(inProg.body.data.items[0].available).toBe(false);

    const fin = await request(`/api/progress?status=finished`, { cookie });
    expect(fin.body.data.items).toHaveLength(1);
    expect(fin.body.data.items[0].book.id).toBe(other.id);
    expect(fin.body.data.items[0].available).toBe(true);
    expect(fin.body.data.nextCursor).toBeNull();
  });
});

describe("bookmarks", () => {
  it("create/list/patch/delete and ownership", async () => {
    const a = await createUser();
    const b = await createUser();
    const book = await createBook();
    const [c1, c2] = book.chapters;

    const mk = (chapterId: string, positionSec: number) =>
      request(`/api/bookmarks`, { method: "POST", json: { bookId: book.id, chapterId, positionSec }, cookie: a.cookie });
    const created = await mk(c2!.id, 50);
    expect(created.status).toBe(201);
    await mk(c1!.id, 70);
    await mk(c1!.id, 20);

    const list = await request(`/api/bookmarks?bookId=${book.id}`, { cookie: a.cookie });
    expect(list.status).toBe(200);
    expect(list.body.data.bookmarks.map((x: any) => [x.chapterId === c1!.id ? 1 : 2, x.positionSec])).toEqual([
      [1, 20],
      [1, 70],
      [2, 50],
    ]);
    expect((await request(`/api/bookmarks`, { cookie: a.cookie })).status).toBe(400);

    const id = created.body.data.bookmark.id;
    const foreign = await request(`/api/bookmarks/${id}`, { method: "PATCH", json: { note: "x" }, cookie: b.cookie });
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe("BOOKMARK_NOT_FOUND");
    expect((await request(`/api/bookmarks/${id}`, { method: "DELETE", cookie: b.cookie })).status).toBe(404);

    const patched = await request(`/api/bookmarks/${id}`, { method: "PATCH", json: { note: "hi" }, cookie: a.cookie });
    expect(patched.status).toBe(200);
    expect(patched.body.data.bookmark.note).toBe("hi");

    expect((await request(`/api/bookmarks/${id}`, { method: "DELETE", cookie: a.cookie })).status).toBe(204);
    expect(await prisma.bookmark.count()).toBe(2);
  });

  it("foreign chapter -> 400 CHAPTER_NOT_IN_BOOK", async () => {
    const a = await createUser();
    const x = await createBook();
    const y = await createBook();
    const res = await request(`/api/bookmarks`, {
      method: "POST",
      json: { bookId: x.id, chapterId: y.chapters[0]!.id, positionSec: 1 },
      cookie: a.cookie,
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("CHAPTER_NOT_IN_BOOK");
  });

  it("caps bookmarks per user per book -> 409 BOOKMARK_LIMIT", async () => {
    const a = await createUser();
    const b = await createUser();
    const book = await createBook();
    const chapterId = book.chapters[0]!.id;
    await prisma.bookmark.createMany({
      data: Array.from({ length: MAX_BOOKMARKS_PER_BOOK }, (_, i) => ({
        userId: a.user.id,
        bookId: book.id,
        chapterId,
        positionSec: i,
      })),
    });
    const post = (cookie: string) =>
      request(`/api/bookmarks`, { method: "POST", json: { bookId: book.id, chapterId, positionSec: 1 }, cookie });

    const over = await post(a.cookie);
    expect(over.status).toBe(409);
    expect(over.body.code).toBe("BOOKMARK_LIMIT");
    // The cap is per user: someone else can still bookmark the same book.
    expect((await post(b.cookie)).status).toBe(201);
  });
});
