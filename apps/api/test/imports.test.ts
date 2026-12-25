import { prisma } from "#src/lib/prisma-helper";
import { deleteObjects, putObjectFromStream } from "#src/lib/storage";
import { ImportMapError, mapLibrivoxBook } from "#src/features/imports/mapper";
import { runImport } from "#src/features/imports/queue";
import searchFixture from "./fixtures/librivox-search.json";
import bookFixture from "./fixtures/librivox-book.json";
import { createUser } from "./helpers/factories";
import { resetDb } from "./helpers/db";
import { request } from "./helpers/request";

vi.mock("#src/lib/storage", async () => {
  const actual = await vi.importActual<typeof import("#src/lib/storage")>("#src/lib/storage");
  return {
    ...actual,
    UPLOAD_RULES: { ...actual.UPLOAD_RULES, audio: { ...actual.UPLOAD_RULES.audio, maxBytes: 1000 } },
    putObjectFromStream: vi.fn(async (_k: string, body: any) => {
      // drain so the response body is consumed
      if (body?.getReader) await new Response(body).arrayBuffer();
    }),
    deleteObjects: vi.fn(async () => ({ failed: [] as string[] })),
  };
});

const raw = (bookFixture as any).books[0];
const BOOK_ID = String(raw.id);

function stubFetch(handler?: (url: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: any) => {
    const url = String(input);
    if (handler) return handler(url);
    if (url.includes("librivox.org/api/feed/audiobooks")) {
      return Response.json(url.includes("id=") ? bookFixture : searchFixture);
    }
    return new Response("audio-bytes", { headers: { "content-type": "audio/mpeg" } });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(async () => {
  await resetDb();
  vi.mocked(putObjectFromStream).mockClear();
  vi.mocked(deleteObjects).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("mapLibrivoxBook", () => {
  it("maps sorted chapters, int durations and stripped description", () => {
    const shuffled = { ...raw, sections: [...raw.sections].reverse() };
    const mapped = mapLibrivoxBook(shuffled);
    expect(mapped.chapters.map((c) => c.order)).toEqual(raw.sections.map((_: any, i: number) => i + 1));
    expect(mapped.chapters.every((c) => Number.isInteger(c.durationSec) && c.durationSec > 0)).toBe(true);
    expect(mapped.chapters[0]!.sourceUrl).toBe(raw.sections[0].listen_url);
    expect(mapped.description).not.toMatch(/<[^>]+>/);
    expect(mapped.authorName).toBe("Ernst Constantin");
    expect(mapped.publishedYear).toBe(1891);
    expect(mapped.language).toBe("de");
  });

  it("strips html, decodes entities, tolerates non-numeric playtime", () => {
    const m = mapLibrivoxBook({
      ...raw,
      description: "<p>Tom &amp; Jerry &lt;3 &quot;hi&quot; it&#39;s</p>",
      sections: [{ ...raw.sections[0], playtime: "abc" }],
    });
    expect(m.description).toBe(`Tom & Jerry <3 "hi" it's`);
    expect(m.chapters[0]!.durationSec).toBe(0);
  });

  it("throws ImportMapError without sections or title", () => {
    expect(() => mapLibrivoxBook({ ...raw, sections: [] })).toThrow(ImportMapError);
    expect(() => mapLibrivoxBook({ ...raw, title: "" })).toThrow(ImportMapError);
    expect(() => mapLibrivoxBook(null)).toThrow(ImportMapError);
  });

  it("rejects non-http audio urls", () => {
    const bad = { ...raw, sections: [{ ...raw.sections[0], listen_url: "file:///etc/passwd" }] };
    expect(() => mapLibrivoxBook(bad)).toThrow(ImportMapError);
  });
});

describe("imports API", () => {
  async function start(cookie: string, body: object = { externalId: BOOK_ID }) {
    return request("/api/admin/imports", { method: "POST", json: body, cookie });
  }

  it("listener 403; super admin 201 QUEUED; runImport -> DONE with draft book", async () => {
    stubFetch();
    const listener = await createUser();
    expect((await start(listener.cookie)).status).toBe(403);

    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    expect(res.status).toBe(201);
    expect(res.body.data.job.status).toBe("QUEUED");

    await runImport(res.body.data.job.id);
    const job = await prisma.importJob.findUniqueOrThrow({ where: { id: res.body.data.job.id } });
    expect(job.status).toBe("DONE");
    const book = await prisma.book.findUniqueOrThrow({
      where: { id: job.bookId! },
      include: { chapters: true },
    });
    expect(book).toMatchObject({
      source: "LIBRIVOX",
      sourceExternalId: BOOK_ID,
      status: "DRAFT",
      accessLevel: "FREE",
      ownerId: admin.user.id,
    });
    expect(book.chapters).toHaveLength(raw.sections.length);
    expect(book.chapters[0]!.externalAudioUrl).toMatch(/^https:/);
    expect(book.totalDurationSec).toBe(book.chapters.reduce((s, c) => s + c.durationSec, 0));
    expect(putObjectFromStream).not.toHaveBeenCalled();

    const get = await request(`/api/admin/imports/${job.id}`, { cookie: admin.cookie });
    expect(get.body.data.job.status).toBe("DONE");
    const list = await request("/api/admin/imports", { cookie: admin.cookie });
    expect(list.body.data.items).toHaveLength(1);
  });

  it("saves the book's cover, which LibriVox sends only when asked", async () => {
    stubFetch((url) => {
      if (!url.includes("librivox.org/api/feed/audiobooks")) {
        return new Response("image-bytes", { headers: { "content-type": "image/jpeg" } });
      }
      const cover = url.includes("coverart=1") ? { coverart_jpg: "https://archive.org/cover.jpg" } : {};
      return Response.json({ books: [{ ...raw, ...cover }] });
    });
    const admin = await createUser({ superAdmin: true });
    const job = await prisma.importJob.create({
      data: { source: "LIBRIVOX", externalId: BOOK_ID, createdById: admin.user.id },
    });
    await runImport(job.id);
    const book = await prisma.book.findFirstOrThrow();
    expect(book.coverKey).toMatch(/^covers\/.+\.jpg$/);
  });

  it("title is null before fetch, set while RUNNING and when DONE", async () => {
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    const id = res.body.data.job.id;
    expect(res.body.data.job.title).toBeNull();
    expect((await request(`/api/admin/imports/${id}`, { cookie: admin.cookie })).body.data.job.title).toBeNull();

    let runningTitle: unknown = "unset";
    stubFetch(async (url) => {
      if (url.includes("librivox.org/api/feed")) return Response.json(bookFixture);
      const row = await prisma.importJob.findUniqueOrThrow({ where: { id } });
      if (row.status === "RUNNING") runningTitle = row.title;
      return new Response("audio-bytes", { headers: { "content-type": "audio/mpeg" } });
    });
    await prisma.importJob.update({ where: { id }, data: { copyToStorage: true } });
    await runImport(id);
    expect(runningTitle).toBe(raw.title);
    const get = await request(`/api/admin/imports/${id}`, { cookie: admin.cookie });
    expect(get.body.data.job).toMatchObject({ status: "DONE", title: raw.title });
  });

  it("fetch failure keeps title null", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("network down"))));
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    await runImport(res.body.data.job.id);
    const get = await request(`/api/admin/imports/${res.body.data.job.id}`, { cookie: admin.cookie });
    expect(get.body.data.job).toMatchObject({ status: "FAILED", title: null });
  });

  it("re-import -> 409 ALREADY_IMPORTED; search flags alreadyImported", async () => {
    stubFetch();
    const admin = await createUser({ superAdmin: true });
    const first = await start(admin.cookie);
    // active job blocks too
    const dupActive = await start(admin.cookie);
    expect(dupActive.status).toBe(409);
    expect(dupActive.body.code).toBe("ALREADY_IMPORTED");

    await runImport(first.body.data.job.id);
    const dup = await start(admin.cookie);
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("ALREADY_IMPORTED");

    const s = await request("/api/admin/imports/search?q=Gift", { cookie: admin.cookie });
    expect(s.status).toBe(200);
    const results = s.body.data.results;
    expect(results.length).toBeGreaterThan(1);
    expect(results.find((r: any) => r.externalId === BOOK_ID).alreadyImported).toBe(true);
    expect(results.find((r: any) => r.externalId !== BOOK_ID).alreadyImported).toBe(false);

    expect((await request("/api/admin/imports/search?q=%20", { cookie: admin.cookie })).status).toBe(400);
  });

  it("fetch rejecting -> FAILED with error, no Book; retry allowed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("network down"))));
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    await runImport(res.body.data.job.id);
    const job = await prisma.importJob.findUniqueOrThrow({ where: { id: res.body.data.job.id } });
    expect(job.status).toBe("FAILED");
    expect(job.error).toContain("network down");
    expect(await prisma.book.count()).toBe(0);
    expect((await start(admin.cookie)).status).toBe(201);
  });

  it("runImport is a no-op for a finished job", async () => {
    const fetchMock = stubFetch();
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    await runImport(res.body.data.job.id);
    fetchMock.mockClear();
    await runImport(res.body.data.job.id);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await prisma.book.count()).toBe(1);
  });

  it("copyToStorage uploads audio and stores keys; failure cleans up uploads", async () => {
    stubFetch();
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie, { externalId: BOOK_ID, copyToStorage: true });
    await runImport(res.body.data.job.id);
    const job = await prisma.importJob.findUniqueOrThrow({ where: { id: res.body.data.job.id } });
    expect(job.status).toBe("DONE");
    const chapters = await prisma.chapter.findMany({ where: { bookId: job.bookId! } });
    expect(chapters.every((c) => c.audioKey?.startsWith(`audio/${job.bookId}/`) && !c.externalAudioUrl)).toBe(true);
    expect(putObjectFromStream).toHaveBeenCalledTimes(raw.sections.length);

    // failure on the 3rd chapter download
    await resetDb();
    vi.mocked(putObjectFromStream).mockClear();
    let audioCalls = 0;
    stubFetch((url) => {
      if (url.includes("librivox.org/api/feed")) return Response.json(bookFixture);
      if (++audioCalls === 3) return new Response("nope", { status: 500 });
      return new Response("audio-bytes", { headers: { "content-type": "audio/mpeg" } });
    });
    const admin2 = await createUser({ superAdmin: true });
    const r2 = await start(admin2.cookie, { externalId: BOOK_ID, copyToStorage: true });
    await runImport(r2.body.data.job.id);
    const j2 = await prisma.importJob.findUniqueOrThrow({ where: { id: r2.body.data.job.id } });
    expect(j2.status).toBe("FAILED");
    expect(await prisma.book.count()).toBe(0);
    expect(deleteObjects).toHaveBeenCalledTimes(1);
    expect(vi.mocked(deleteObjects).mock.calls[0]![0]).toHaveLength(2);
  });

  async function failedJobFor(handler: (url: string) => Response) {
    stubFetch((url) => (url.includes("librivox.org/api/feed") ? Response.json(bookFixture) : handler(url)));
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie, { externalId: BOOK_ID, copyToStorage: true });
    await runImport(res.body.data.job.id);
    return prisma.importJob.findUniqueOrThrow({ where: { id: res.body.data.job.id } });
  }

  it("fails when Content-Length exceeds the audio max", async () => {
    const job = await failedJobFor(
      () => new Response("x", { headers: { "content-type": "audio/mpeg", "content-length": "5000" } }),
    );
    expect(job.status).toBe("FAILED");
    expect(job.error).toMatch(/too large/i);
    expect(await prisma.book.count()).toBe(0);
  });

  it("fails when a stream without Content-Length exceeds the audio max", async () => {
    const job = await failedJobFor(() => {
      const chunk = new Uint8Array(600);
      let n = 0;
      const body = new ReadableStream({
        pull(ctrl) {
          if (n++ < 5) ctrl.enqueue(chunk);
          else ctrl.close();
        },
      });
      return new Response(body, { headers: { "content-type": "audio/mpeg" } });
    });
    expect(job.status).toBe("FAILED");
    expect(job.error).toMatch(/too large/i);
    expect(await prisma.book.count()).toBe(0);
  });

  it("concurrent runImport on one job ends DONE with one book", async () => {
    stubFetch();
    const admin = await createUser({ superAdmin: true });
    const res = await start(admin.cookie);
    await Promise.all([runImport(res.body.data.job.id), runImport(res.body.data.job.id)]);
    const job = await prisma.importJob.findUniqueOrThrow({ where: { id: res.body.data.job.id } });
    expect(job.status).toBe("DONE");
    expect(await prisma.book.count()).toBe(1);
  });
});
