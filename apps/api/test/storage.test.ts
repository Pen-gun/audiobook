import {
  UPLOAD_RULES,
  buildObjectKey,
  deleteObjects,
  presignGet,
  presignPut,
  publicCoverUrl,
} from "#src/lib/storage";

describe("storage", () => {
  it("builds audio keys", () => {
    expect(buildObjectKey("audio", "b1", "audio/mpeg")).toMatch(/^audio\/b1\/[0-9a-f-]{36}\.mp3$/);
  });

  it("builds cover keys", () => {
    expect(buildObjectKey("cover", "b1", "image/jpeg")).toMatch(/^covers\/b1\/[0-9a-f-]{36}\.jpg$/);
  });

  it("rejects content types not allowed for the kind", () => {
    expect(() => buildObjectKey("cover", "b1", "audio/mpeg")).toThrow();
    expect(() => buildObjectKey("audio", "b1", "image/png")).toThrow();
  });

  it("exposes upload rules", () => {
    expect(UPLOAD_RULES.cover.maxBytes).toBe(5_242_880);
    expect(UPLOAD_RULES.audio.prefix).toBe("audio");
  });

  it("presigns GET for 3600s", async () => {
    const { url, expiresAt } = await presignGet("audio/b1/x.mp3");
    expect(url).toContain("audio/b1/x.mp3");
    expect(url).toContain("X-Amz-Expires=3600");
    expect(Number.isNaN(Date.parse(expiresAt))).toBe(false);
  });

  it("presigns PUT for 900s", async () => {
    const { url } = await presignPut("audio/b1/x.mp3", "audio/mpeg", 1234);
    expect(url).toContain("X-Amz-Expires=900");
    expect(url.toLowerCase()).not.toContain("x-amz-checksum");
    expect(url.toLowerCase()).not.toContain("x-amz-sdk-checksum");
    const signed = decodeURIComponent(new URL(url).searchParams.get("X-Amz-SignedHeaders")!);
    expect(signed).toContain("content-length");
    expect(signed).toContain("content-type");
  });

  it("builds public cover urls", () => {
    expect(publicCoverUrl(null)).toBeNull();
    const base = process.env.S3_PUBLIC_BASE_URL!.replace(/\/$/, "");
    expect(publicCoverUrl("covers/b/x.jpg")).toBe(`${base}/covers/b/x.jpg`);
  });

  it("deleteObjects with no keys is a no-op", async () => {
    expect(await deleteObjects([])).toEqual({ failed: [] });
  });
});
