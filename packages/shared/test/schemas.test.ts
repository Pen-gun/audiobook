import { describe, expect, it } from "vitest";
import {
  bookListQuery,
  createBookBody,
  updateBookBody,
  createChapterBody,
  upsertReviewBody,
  upsertProgressBody,
  createBookmarkBody,
  libraryQuery,
  roleBody,
  presignUploadBody,
  startImportBody,
  LENGTH_BUCKETS,
} from "../src/index.js";

describe("schemas", () => {
  it("createChapterBody requires exactly one audio source", () => {
    const base = { title: "Ch 1", durationSec: 60 };
    expect(createChapterBody.safeParse(base).success).toBe(false);
    expect(
      createChapterBody.safeParse({ ...base, audioKey: "a", externalAudioUrl: "https://x.test/a.mp3" }).success,
    ).toBe(false);
    expect(createChapterBody.safeParse({ ...base, audioKey: "a" }).success).toBe(true);
    expect(createChapterBody.safeParse({ ...base, externalAudioUrl: "https://x.test/a.mp3" }).success).toBe(true);
    expect(createChapterBody.safeParse({ ...base, externalAudioUrl: "ftp://x.test/a.mp3" }).success).toBe(false);
    expect(createChapterBody.safeParse({ ...base, externalAudioUrl: "nope" }).success).toBe(false);
  });

  it("upsertReviewBody rejects rating 0 and 6", () => {
    expect(upsertReviewBody.safeParse({ rating: 0 }).success).toBe(false);
    expect(upsertReviewBody.safeParse({ rating: 6 }).success).toBe(false);
    expect(upsertReviewBody.safeParse({ rating: 5 }).success).toBe(true);
  });

  it("bookListQuery defaults and coercion", () => {
    const r = bookListQuery.parse({});
    // Omitted sort is resolved by the API: relevance with q, newest without.
    expect(r.sort).toBeUndefined();
    expect(bookListQuery.parse({ sort: "newest" }).sort).toBe("newest");
    expect(r.limit).toBe(24);
    expect(bookListQuery.parse({ limit: "10" }).limit).toBe(10);
    expect(bookListQuery.safeParse({ length: "huge" }).success).toBe(false);
  });

  it("bookListQuery.q trims and treats blank as undefined", () => {
    expect(bookListQuery.parse({ q: "   " }).q).toBeUndefined();
    expect(bookListQuery.parse({ q: "" }).q).toBeUndefined();
    expect(bookListQuery.parse({ q: "  hi " }).q).toBe("hi");
    expect(bookListQuery.safeParse({ q: "a".repeat(201) }).success).toBe(false);
  });

  it("createBookBody rejects 6 genres and applies defaults", () => {
    const base = { title: "T", authorName: "A" };
    expect(createBookBody.safeParse({ ...base, genreIds: ["1", "2", "3", "4", "5", "6"] }).success).toBe(false);
    const ok = createBookBody.parse(base);
    expect(ok.language).toBe("en");
    expect(ok.accessLevel).toBe("FREE");
    expect(ok.genreIds).toEqual([]);
  });

  it("updateBookBody parses {} to {} (no injected defaults)", () => {
    expect(updateBookBody.parse({})).toEqual({});
    expect(updateBookBody.parse({ coverKey: null })).toEqual({ coverKey: null });
    expect(updateBookBody.safeParse({ title: "" }).success).toBe(false);
  });

  it("progress and bookmark positionSec", () => {
    expect(upsertProgressBody.safeParse({ chapterId: "c" }).success).toBe(false);
    expect(upsertProgressBody.safeParse({ chapterId: "c", positionSec: -1 }).success).toBe(false);
    expect(upsertProgressBody.safeParse({ chapterId: "c", positionSec: 1.5 }).success).toBe(false);
    expect(upsertProgressBody.safeParse({ chapterId: "c", positionSec: 0 }).success).toBe(true);
    expect(createBookmarkBody.safeParse({ bookId: "b", chapterId: "c" }).success).toBe(false);
    expect(createBookmarkBody.safeParse({ bookId: "b", chapterId: "c", positionSec: 3, note: "x" }).success).toBe(true);
  });

  it("libraryQuery, roleBody, presign, import", () => {
    expect(libraryQuery.parse({ shelf: "saved", limit: "5" }).limit).toBe(5);
    expect(libraryQuery.safeParse({}).success).toBe(false);
    expect(roleBody.safeParse({ name: "x", permissionKeys: ["book:create"] }).success).toBe(true);
    expect(roleBody.safeParse({ name: "x", permissionKeys: ["bogus"] }).success).toBe(false);
    expect(presignUploadBody.safeParse({ kind: "video", bookId: "b", contentType: "x", sizeBytes: 1 }).success).toBe(false);
    expect(presignUploadBody.safeParse({ kind: "cover", bookId: "b", contentType: "image/png", sizeBytes: 0 }).success).toBe(false);
    expect(startImportBody.parse({ externalId: "1" }).copyToStorage).toBe(false);
  });

  it("LENGTH_BUCKETS", () => {
    expect(LENGTH_BUCKETS).toEqual({ shortBelowSec: 10800, longAboveSec: 36000 });
  });
});
