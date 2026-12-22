import { prisma } from "#src/lib/prisma-helper";
import { deleteObjects } from "#src/lib/storage";
import { createBook, createUser } from "./helpers/factories";
import { resetDb } from "./helpers/db";
import { request } from "./helpers/request";

vi.mock("#src/lib/storage", async () => {
  const actual = await vi.importActual<typeof import("#src/lib/storage")>("#src/lib/storage");
  return {
    ...actual,
    objectExists: vi.fn(async () => true),
    deleteObjects: vi.fn(async () => ({ failed: [] as string[] })),
  };
});

const MB = 1024 * 1024;
const bookBody = { title: "Harbor Lights", authorName: "A. Writer" };

beforeEach(async () => {
  await resetDb();
  vi.mocked(deleteObjects).mockClear();
});

describe("admin books", () => {
  it("listener cannot create; super admin creates draft with unique slugs", async () => {
    const listener = await createUser();
    const denied = await request("/api/admin/books", { method: "POST", json: bookBody, cookie: listener.cookie });
    expect(denied.status).toBe(403);

    const admin = await createUser({ superAdmin: true });
    const a = await request("/api/admin/books", { method: "POST", json: bookBody, cookie: admin.cookie });
    expect(a.status).toBe(201);
    expect(a.body.data.book).toMatchObject({ status: "DRAFT", slug: "harbor-lights", source: "UPLOAD" });
    expect(a.body.data.book.ownerId).toBe(admin.user.id);
    const b = await request("/api/admin/books", { method: "POST", json: bookBody, cookie: admin.cookie });
    expect(b.body.data.book.slug).toBe("harbor-lights-2");
  });

  it("author edits own book only; list shows only own", async () => {
    const author = await createUser({ roles: ["author"] });
    const other = await createUser({ roles: ["author"] });
    const mine = await createBook({ ownerId: author.user.id, status: "DRAFT" });
    const theirs = await createBook({ ownerId: other.user.id, status: "DRAFT" });

    const ok = await request(`/api/admin/books/${mine.id}`, {
      method: "PATCH",
      json: { title: "New Title" },
      cookie: author.cookie,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.book.title).toBe("New Title");
    expect(ok.body.data.book.slug).toBe(mine.slug);

    const denied = await request(`/api/admin/books/${theirs.id}`, {
      method: "PATCH",
      json: { title: "x" },
      cookie: author.cookie,
    });
    expect(denied.status).toBe(403);
    expect((await request(`/api/admin/books/${theirs.id}`, { cookie: author.cookie })).status).toBe(403);
    expect((await request(`/api/admin/books/${mine.id}`, { cookie: author.cookie })).status).toBe(200);

    const list = await request("/api/admin/books", { cookie: author.cookie });
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((b: { id: string }) => b.id)).toEqual([mine.id]);
  });

  it("cover key must be under covers/<id>/ and old cover is deleted", async () => {
    const author = await createUser({ roles: ["author"] });
    const book = await createBook({
      ownerId: author.user.id,
      status: "DRAFT",
      coverKey: "covers/old/a.jpg",
    });
    const bad = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      json: { coverKey: "covers/other/a.jpg" },
      cookie: author.cookie,
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("INVALID_KEY");

    const good = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      json: { coverKey: `covers/${book.id}/new.jpg` },
      cookie: author.cookie,
    });
    expect(good.status).toBe(200);
    expect(deleteObjects).toHaveBeenCalledWith(["covers/old/a.jpg"]);
  });

  it("publish needs chapters and book:publish", async () => {
    const author = await createUser({ roles: ["author"] });
    const moderator = await createUser({ roles: ["moderator"] });
    const empty = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 0 });
    const full = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 1 });

    const none = await request(`/api/admin/books/${empty.id}/status`, {
      method: "POST",
      json: { status: "PUBLISHED" },
      cookie: moderator.cookie,
    });
    expect(none.status).toBe(400);
    expect(none.body.code).toBe("NO_CHAPTERS");

    const noPerm = await request(`/api/admin/books/${full.id}/status`, {
      method: "POST",
      json: { status: "PUBLISHED" },
      cookie: author.cookie,
    });
    expect(noPerm.status).toBe(403);

    const ok = await request(`/api/admin/books/${full.id}/status`, {
      method: "POST",
      json: { status: "PUBLISHED" },
      cookie: moderator.cookie,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.book.status).toBe("PUBLISHED");

    // Author may archive own book (book:delete:own) but not publish.
    const arch = await request(`/api/admin/books/${full.id}/status`, {
      method: "POST",
      json: { status: "ARCHIVED" },
      cookie: author.cookie,
    });
    expect(arch.status).toBe(200);
  });
});

describe("admin chapters", () => {
  async function setup() {
    const author = await createUser({ roles: ["author"] });
    const book = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 0 });
    const add = (title: string, durationSec: number, audioKey?: string) =>
      request(`/api/admin/books/${book.id}/chapters`, {
        method: "POST",
        json: { title, durationSec, audioKey: audioKey ?? `audio/${book.id}/${title}.mp3` },
        cookie: author.cookie,
      });
    return { author, book, add };
  }

  it("appends in order and sums duration; rejects foreign keys", async () => {
    const { book, add, author } = await setup();
    for (const [t, d] of [["c1", 100], ["c2", 200], ["c3", 300]] as const) {
      expect((await add(t, d)).status).toBe(201);
    }
    const chapters = await prisma.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } });
    expect(chapters.map((c) => c.order)).toEqual([1, 2, 3]);
    expect((await prisma.book.findUniqueOrThrow({ where: { id: book.id } })).totalDurationSec).toBe(600);

    const bad = await add("bad", 10, "audio/other-book/x.mp3");
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("INVALID_KEY");

    const patch = await request(`/api/admin/books/${book.id}/chapters/${chapters[0]!.id}`, {
      method: "PATCH",
      json: { title: "Renamed" },
      cookie: author.cookie,
    });
    expect(patch.status).toBe(200);
    expect(patch.body.data.chapter.title).toBe("Renamed");
  });

  it("the same audioKey posted twice -> 409 AUDIO_KEY_IN_USE", async () => {
    const { book, add } = await setup();
    const key = `audio/${book.id}/shared.mp3`;
    expect((await add("c1", 100, key)).status).toBe(201);
    const dup = await add("c2", 100, key);
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("AUDIO_KEY_IN_USE");
    expect(await prisma.chapter.count({ where: { bookId: book.id } })).toBe(1);
  });

  it("reorder reverses chapters", async () => {
    const { book, add, author } = await setup();
    for (const t of ["c1", "c2", "c3"]) await add(t, 100);
    const [c1, c2, c3] = (await prisma.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } })) as unknown as [{ id: string }, { id: string }, { id: string }];

    const res = await request(`/api/admin/books/${book.id}/chapters/order`, {
      method: "PUT",
      json: { chapterIds: [c3.id, c2.id, c1.id] },
      cookie: author.cookie,
    });
    expect(res.status).toBe(200);
    const after = await prisma.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } });
    expect(after.map((c) => c.id)).toEqual([c3.id, c2.id, c1.id]);
    expect(after.map((c) => c.order)).toEqual([1, 2, 3]);

    const mismatch = await request(`/api/admin/books/${book.id}/chapters/order`, {
      method: "PUT",
      json: { chapterIds: [c3.id, c2.id] },
      cookie: author.cookie,
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe("ORDER_MISMATCH");
  });

  it("deleting the middle chapter compacts orders and deletes its audio", async () => {
    const { book, add, author } = await setup();
    for (const t of ["c1", "c2", "c3"]) await add(t, 100);
    const c2 = (await prisma.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } }))[1]!;

    const res = await request(`/api/admin/books/${book.id}/chapters/${c2.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect(res.status).toBe(204);
    const after = await prisma.chapter.findMany({ where: { bookId: book.id }, orderBy: { order: "asc" } });
    expect(after.map((c) => c.order)).toEqual([1, 2]);
    expect(deleteObjects).toHaveBeenCalledWith([c2.audioKey]);
    expect((await prisma.book.findUniqueOrThrow({ where: { id: book.id } })).totalDurationSec).toBe(200);
  });

  it("moves progress to the next chapter when its chapter is deleted", async () => {
    const author = await createUser({ roles: ["author"] });
    const listener = await createUser();
    const book = await createBook({ ownerId: author.user.id, status: "PUBLISHED", chapters: 3 });
    const c2 = book.chapters[1]!;
    const c3 = book.chapters[2]!;
    await prisma.progress.create({
      data: { userId: listener.user.id, bookId: book.id, chapterId: c2.id, positionSec: 120, completedAt: new Date() },
    });

    const res = await request(`/api/admin/books/${book.id}/chapters/${c2.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect(res.status).toBe(204);
    const p = await prisma.progress.findUniqueOrThrow({
      where: { userId_bookId: { userId: listener.user.id, bookId: book.id } },
      include: { chapter: true },
    });
    expect(p.chapterId).toBe(c3.id);
    expect(p.chapter.order).toBe(2);
    expect(p.positionSec).toBe(0);
    expect(p.completedAt).toBeNull();
  });

  it("deleting the only chapter removes progress", async () => {
    const author = await createUser({ roles: ["author"] });
    const listener = await createUser();
    const book = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 1 });
    await prisma.progress.create({
      data: { userId: listener.user.id, bookId: book.id, chapterId: book.chapters[0]!.id },
    });
    const res = await request(`/api/admin/books/${book.id}/chapters/${book.chapters[0]!.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect(res.status).toBe(204);
    expect(await prisma.progress.count({ where: { bookId: book.id } })).toBe(0);
  });
});

describe("permanent delete", () => {
  it("409 unless archived; super admin only; removes objects", async () => {
    const admin = await createUser({ superAdmin: true });
    const moderator = await createUser({ roles: ["moderator"] });
    const reader = await createUser();
    const pub = await createBook({ ownerId: admin.user.id, status: "PUBLISHED" });
    expect((await request(`/api/admin/books/${pub.id}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(409);

    const arch = await createBook({
      ownerId: admin.user.id,
      status: "ARCHIVED",
      chapters: 2,
      coverKey: "covers/x/c.jpg",
    });
    await prisma.progress.create({
      data: { userId: reader.user.id, bookId: arch.id, chapterId: arch.chapters[0]!.id },
    });
    expect((await request(`/api/admin/books/${arch.id}`, { method: "DELETE", cookie: moderator.cookie })).status).toBe(403);

    const res = await request(`/api/admin/books/${arch.id}`, { method: "DELETE", cookie: admin.cookie });
    expect(res.status).toBe(204);
    expect(await prisma.book.count({ where: { id: arch.id } })).toBe(0);
    expect(deleteObjects).toHaveBeenCalledTimes(1);
    const keys = vi.mocked(deleteObjects).mock.calls[0]![0];
    expect([...keys].sort()).toEqual(["covers/x/c.jpg", ...arch.chapters.map((c) => c.audioKey!)].sort());
  });
});

describe("uploads presign", () => {
  it("validates type and size and returns a key", async () => {
    const author = await createUser({ roles: ["author"] });
    const book = await createBook({ ownerId: author.user.id, status: "DRAFT" });
    const post = (json: unknown) =>
      request("/api/admin/uploads/presign", { method: "POST", json, cookie: author.cookie });

    const ok = await post({ kind: "audio", bookId: book.id, contentType: "audio/mpeg", sizeBytes: 10 * MB });
    expect(ok.status).toBe(200);
    expect(ok.body.data.key.startsWith(`audio/${book.id}/`)).toBe(true);
    expect(typeof ok.body.data.uploadUrl).toBe("string");
    expect(ok.body.data.expiresAt).toBeTruthy();

    const pdf = await post({ kind: "audio", bookId: book.id, contentType: "application/pdf", sizeBytes: MB });
    expect(pdf.status).toBe(400);
    expect(pdf.body.code).toBe("UNSUPPORTED_TYPE");

    const big = await post({ kind: "cover", bookId: book.id, contentType: "image/png", sizeBytes: 6 * MB });
    expect(big.status).toBe(400);
    expect(big.body.code).toBe("FILE_TOO_LARGE");

    const other = await createBook({ status: "DRAFT" });
    const foreign = await post({ kind: "audio", bookId: other.id, contentType: "audio/mpeg", sizeBytes: MB });
    expect(foreign.status).toBe(403);
    const missing = await post({ kind: "audio", bookId: "nope", contentType: "audio/mpeg", sizeBytes: MB });
    expect(missing.status).toBe(404);
  });
});

describe("fix round 1", () => {
  it("refuses to delete the last chapter of a published book, allows it for a draft", async () => {
    const author = await createUser({ roles: ["author"] });
    const pub = await createBook({ ownerId: author.user.id, status: "PUBLISHED", chapters: 1 });
    const res = await request(`/api/admin/books/${pub.id}/chapters/${pub.chapters[0]!.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("LAST_CHAPTER");
    expect(await prisma.chapter.count({ where: { bookId: pub.id } })).toBe(1);

    const draft = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 1 });
    const ok = await request(`/api/admin/books/${draft.id}/chapters/${draft.chapters[0]!.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect(ok.status).toBe(204);
  });

  it("lets a moderator unpublish but not move a draft to pending", async () => {
    const author = await createUser({ roles: ["author"] });
    const moderator = await createUser({ roles: ["moderator"] });
    const pub = await createBook({ ownerId: author.user.id, status: "PUBLISHED" });
    const draft = await createBook({ ownerId: author.user.id, status: "DRAFT" });
    const un = await request(`/api/admin/books/${pub.id}/status`, {
      method: "POST",
      json: { status: "DRAFT" },
      cookie: moderator.cookie,
    });
    expect(un.status).toBe(200);
    expect(un.body.data.book.status).toBe("DRAFT");
    const pend = await request(`/api/admin/books/${draft.id}/status`, {
      method: "POST",
      json: { status: "PENDING" },
      cookie: moderator.cookie,
    });
    expect(pend.status).toBe(403);
  });

  it("cannot touch another book's chapter through your own book id", async () => {
    const author = await createUser({ roles: ["author"] });
    const a = await createBook({ ownerId: author.user.id, status: "DRAFT" });
    const b = await createBook({ status: "DRAFT", chapters: 1 });
    const bc = b.chapters[0]!;
    const patch = await request(`/api/admin/books/${a.id}/chapters/${bc.id}`, {
      method: "PATCH",
      json: { title: "hijack" },
      cookie: author.cookie,
    });
    const del = await request(`/api/admin/books/${a.id}/chapters/${bc.id}`, {
      method: "DELETE",
      cookie: author.cookie,
    });
    expect([patch.status, del.status]).toEqual([404, 404]);
    const after = await prisma.chapter.findUniqueOrThrow({ where: { id: bc.id } });
    expect(after.title).toBe(bc.title);
    expect(after.order).toBe(bc.order);
  });
});

describe("moderator book access", () => {
  it("a moderator lists and reads a PENDING book, publishes it, but cannot PATCH", async () => {
    const author = await createUser({ roles: ["author"] });
    const moderator = await createUser({ roles: ["moderator"] });
    const pending = await createBook({ ownerId: author.user.id, status: "PENDING" });

    const list = await request("/api/admin/books?status=PENDING", { cookie: moderator.cookie });
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((b: { id: string }) => b.id)).toEqual([pending.id]);

    const detail = await request(`/api/admin/books/${pending.id}`, { cookie: moderator.cookie });
    expect(detail.status).toBe(200);
    expect(detail.body.data.book.chapters).toHaveLength(2);

    const publish = await request(`/api/admin/books/${pending.id}/status`, {
      method: "POST",
      json: { status: "PUBLISHED" },
      cookie: moderator.cookie,
    });
    expect(publish.status).toBe(200);
    expect(publish.body.data.book.status).toBe("PUBLISHED");

    const patch = await request(`/api/admin/books/${pending.id}`, {
      method: "PATCH",
      json: { title: "Nope" },
      cookie: moderator.cookie,
    });
    expect(patch.status).toBe(403);
  });

  it("a listener still gets 403 on the admin list and detail", async () => {
    const listener = await createUser();
    const book = await createBook({ status: "PENDING" });
    expect((await request("/api/admin/books", { cookie: listener.cookie })).status).toBe(403);
    expect((await request(`/api/admin/books/${book.id}`, { cookie: listener.cookie })).status).toBe(403);
  });
});

describe("admin draft preview stream", () => {
  it("owner, moderator and super admin can preview any status; others cannot", async () => {
    const author = await createUser({ roles: ["author"] });
    const otherAuthor = await createUser({ roles: ["author"] });
    const moderator = await createUser({ roles: ["moderator"] });
    const listener = await createUser();
    const draft = await createBook({ ownerId: author.user.id, status: "DRAFT", chapters: 1 });
    const chapterId = draft.chapters[0]!.id;
    const path = `/api/admin/chapters/${chapterId}/stream`;

    const own = await request(path, { cookie: author.cookie });
    expect(own.status).toBe(200);
    expect(own.body.data.url).toContain(draft.chapters[0]!.audioKey);
    expect(own.body.data.url).toContain("X-Amz-Expires=3600");
    expect(own.body.data.expiresAt).toBeTruthy();

    expect((await request(path, { cookie: otherAuthor.cookie })).status).toBe(403);
    expect((await request(path, { cookie: moderator.cookie })).status).toBe(200);
    expect((await request(path, { cookie: listener.cookie })).status).toBe(403);
    expect((await request(path)).status).toBe(401);

    const missing = await request("/api/admin/chapters/does-not-exist/stream", { cookie: moderator.cookie });
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe("CHAPTER_NOT_FOUND");
  });

  it("returns the external URL for linked chapters", async () => {
    const admin = await createUser({ superAdmin: true });
    const book = await createBook({ status: "ARCHIVED", chapters: 0 });
    const ch = await prisma.chapter.create({
      data: { bookId: book.id, title: "x", order: 1, durationSec: 10, externalAudioUrl: "https://example.test/a.mp3" },
    });
    const res = await request(`/api/admin/chapters/${ch.id}/stream`, { cookie: admin.cookie });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ url: "https://example.test/a.mp3", expiresAt: null });
  });
});
