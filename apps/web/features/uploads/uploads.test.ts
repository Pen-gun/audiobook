import { act, renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeXhr, fileOf } from "@/test/fake-xhr";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useFileUpload } from "./api/use-file-upload";
import { checkCover } from "./check-image";
import { UPLOAD_FAILED, uploadToS3 } from "./upload-to-s3";

const png = (size?: number) => fileOf("x.png", "image/png", size);
const bitmap = (width: number, height: number) =>
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width, height, close: () => {} })));

beforeEach(() => FakeXhr.install());
afterEach(() => vi.unstubAllGlobals());

describe("checkCover", () => {
  it("type", async () => {
    expect(await checkCover(fileOf("x.gif", "image/gif"))).toEqual({ error: "Use a JPEG, PNG or WebP image." });
    expect(await checkCover(png(0))).toEqual({ error: "Use a JPEG, PNG or WebP image." });
  });
  it("size, to the byte", async () => {
    bitmap(600, 600);
    expect(await checkCover(png(6 * 1024 * 1024))).toEqual({ error: "This image is larger than 5 MB." });
    expect(await checkCover(png(5_242_881))).toEqual({ error: "This image is larger than 5 MB." });
    expect(await checkCover(png(5_242_880))).toEqual({});
  });
  it("warns about a cover that is not square", async () => {
    bitmap(600, 400);
    expect(await checkCover(png())).toEqual({ warning: "This image is 600×400. Square covers look best." });
    bitmap(600, 600);
    expect(await checkCover(png())).toEqual({});
  });
  it("an image the browser cannot read is not blocked", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("decode"))));
    expect(await checkCover(png())).toEqual({});
  });
});

describe("uploadToS3", () => {
  it("progress, then resolves, without credentials", async () => {
    const onProgress = vi.fn();
    const file = png();
    const done = uploadToS3("https://s3.test/put", file, onProgress);
    const xhr = FakeXhr.all[0]!;
    expect(xhr).toMatchObject({ method: "PUT", url: "https://s3.test/put", withCredentials: false, body: file });
    expect(xhr.headers).toEqual({ "Content-Type": "image/png" });
    xhr.progress(50);
    expect(onProgress).toHaveBeenCalledWith(50);
    await xhr.finish(200);
    await expect(done).resolves.toBeUndefined();
  });
  it("rejects on a refusal and on a lost connection", async () => {
    const refused = expect(uploadToS3("https://s3.test/a", png(), () => {})).rejects.toThrow(UPLOAD_FAILED);
    await FakeXhr.all[0]!.finish(403);
    await refused;
    const lost = expect(uploadToS3("https://s3.test/b", png(), () => {})).rejects.toThrow(UPLOAD_FAILED);
    await FakeXhr.all[1]!.fail();
    await lost;
  });
  it("aborts with its signal, and never starts on an aborted one", async () => {
    const c = new AbortController();
    const done = expect(uploadToS3("https://s3.test/a", png(), () => {}, c.signal)).rejects.toThrow("aborted");
    c.abort();
    await done;
    expect(FakeXhr.all[0]!.aborted).toBe(true);
    await expect(uploadToS3("https://s3.test/a", png(), () => {}, c.signal)).rejects.toThrow("aborted");
    expect(FakeXhr.all).toHaveLength(1);
  });
});

describe("useFileUpload", () => {
  const bodies: unknown[] = [];
  beforeEach(() => {
    bodies.length = 0;
    server.use(
      http.post(`${API}/admin/uploads/presign`, async ({ request }) => {
        bodies.push(await request.json());
        const n = bodies.length;
        return ok({ key: `covers/b1/${n}.png`, uploadUrl: `https://s3.test/${n}`, expiresAt: "2026-12-24T00:00:00Z" });
      }),
    );
  });
  const mount = () => renderHook(() => useFileUpload("cover", "b1"));

  it("presigns, puts the file, reports progress and resolves with the key", async () => {
    const { result } = mount();
    let key!: Promise<string | null>;
    act(() => void (key = result.current.upload(png(123))));
    expect(result.current.progress).toBe(0);
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    expect(bodies).toEqual([{ kind: "cover", bookId: "b1", contentType: "image/png", sizeBytes: 123 }]);
    FakeXhr.all[0]!.progress(62);
    expect(result.current.progress).toBe(62);
    await FakeXhr.all[0]!.finish();
    await expect(key).resolves.toBe("covers/b1/1.png");
    await waitFor(() => expect(result.current.progress).toBeNull());
  });

  it("a second upload replaces the first", async () => {
    const { result } = mount();
    let first!: Promise<string | null>;
    let second!: Promise<string | null>;
    act(() => void (first = result.current.upload(png())));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    act(() => void (second = result.current.upload(png())));
    await expect(first).resolves.toBeNull();
    expect(FakeXhr.all[0]!.aborted).toBe(true);
    expect(result.current.progress).toBe(0);
    await waitFor(() => expect(FakeXhr.all).toHaveLength(2));
    await FakeXhr.all[1]!.finish();
    await expect(second).resolves.toBe("covers/b1/2.png");
  });

  it("cancel resolves with null, also before the presign answers", async () => {
    const { result } = mount();
    let key!: Promise<string | null>;
    act(() => void (key = result.current.upload(png())));
    act(() => result.current.cancel());
    await expect(key).resolves.toBeNull();
    expect(result.current.progress).toBeNull();
    expect(FakeXhr.all).toHaveLength(0);
  });

  it("aborts on unmount", async () => {
    const { result, unmount } = mount();
    let key!: Promise<string | null>;
    act(() => void (key = result.current.upload(png())));
    await waitFor(() => expect(FakeXhr.all).toHaveLength(1));
    unmount();
    await expect(key).resolves.toBeNull();
    expect(FakeXhr.all[0]!.aborted).toBe(true);
  });

  it("rejects with the API's message when the presign is refused", async () => {
    server.use(http.post(`${API}/admin/uploads/presign`, () => fail(400, "File exceeds 5242880 bytes", "FILE_TOO_LARGE")));
    const { result } = mount();
    let key!: Promise<string | null>;
    act(() => void (key = result.current.upload(png())));
    await expect(key).rejects.toThrow("File exceeds 5242880 bytes");
    expect(FakeXhr.all).toHaveLength(0);
    await waitFor(() => expect(result.current.progress).toBeNull());
  });
});
