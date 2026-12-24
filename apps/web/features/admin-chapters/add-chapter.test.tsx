import type { AdminBook, AdminChapter } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminBook } from "@/features/admin-books/api/use-admin-book";
import { checkAudio } from "@/features/uploads/check-audio";
import { qk } from "@/lib/query-keys";
import { FakeAudio } from "@/test/fake-audio";
import { FakeXhr, fileOf } from "@/test/fake-xhr";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: h.toast }));

import { ChapterManager } from "./components/chapter-manager";
import { parseLength } from "./parse-length";
import { readDuration } from "./read-duration";

const mp3 = (name = "chapter-04.mp3") => fileOf(name, "audio/mpeg", 43_200_000);

beforeEach(() => {
  vi.clearAllMocks();
  FakeAudio.install();
  FakeXhr.install();
  Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() }); // jsdom has neither
});

describe("parseLength", () => {
  it.each([
    ["45:00", 2700],
    ["1:05:00", 3900],
    [" 0:01 ", 1],
    ["90:30", 5430],
    ["24:00:00", 86400],
  ])("%s", (text, sec) => expect(parseLength(text)).toBe(sec));
  it.each(["0:00", "25:00:00", "24:00:01", "abc", "", "45", "1:75", "1:75:00", "-1:00", "1:2"])("%j is not a length", (text) =>
    expect(parseLength(text)).toBeNull(),
  );
});

describe("readDuration", () => {
  const read = async (duration: number, event = "loadedmetadata") => {
    const result = readDuration("https://x.test/a.mp3");
    const el = FakeAudio.all.at(-1)!;
    expect(el.src).toBe("https://x.test/a.mp3");
    el.duration = duration;
    el.emit(event);
    return result;
  };
  it("rounds to whole seconds", async () => {
    expect(await read(2700.4)).toBe(2700);
  });
  it("is null when the length is unknown, out of range or unreadable", async () => {
    expect(await read(Infinity)).toBeNull();
    expect(await read(NaN)).toBeNull();
    expect(await read(0.2)).toBeNull();
    expect(await read(90_000)).toBeNull();
    expect(await read(10, "error")).toBeNull();
  });
  it("gives up on a link that never answers", async () => {
    vi.useFakeTimers();
    const result = readDuration("https://x.test/a.mp3");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toBeNull();
    vi.useRealTimers();
  });
  it("reads a file through an object URL and lets it go", async () => {
    const result = readDuration(mp3());
    const el = FakeAudio.all.at(-1)!;
    expect(el.src).toBe("blob:x");
    el.duration = 60;
    el.emit("loadedmetadata");
    expect(await result).toBe(60);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });
});

describe("checkAudio", () => {
  it("checks type and size, to the byte", () => {
    for (const type of ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg"])
      expect(checkAudio(fileOf("a", type, 524_288_000))).toBeUndefined();
    expect(checkAudio(fileOf("a.wav", "audio/wav"))).toBe("Use an MP3, M4A, AAC or OGG file.");
    expect(checkAudio(fileOf("a.mp3", "audio/mpeg", 0))).toBe("Use an MP3, M4A, AAC or OGG file.");
    expect(checkAudio(fileOf("a.mp3", "audio/mpeg", 524_288_001))).toBe("This file is larger than 500 MB.");
  });
});

describe("AddChapterPanel", () => {
  let qc: QueryClient;
  let stored: AdminBook;
  let presigns: unknown[];
  let posts: unknown[];

  function Live() {
    const { data } = useAdminBook("b1");
    return data ? <ChapterManager book={data} canEdit /> : null;
  }
  async function setup(over: Partial<AdminBook> = {}) {
    stored = { ...adminBookFixture, ...over };
    presigns = [];
    posts = [];
    server.use(
      http.get(`${API}/admin/books/b1`, () => ok({ book: stored })),
      http.post(`${API}/admin/uploads/presign`, async ({ request }) => {
        presigns.push(await request.json());
        const n = presigns.length;
        return ok({ key: `audio/b1/new-${n}.mp3`, uploadUrl: `https://s3.test/${n}`, expiresAt: "2026-12-24T00:00:00Z" });
      }),
      http.post(`${API}/admin/books/b1/chapters`, async ({ request }) => {
        const body = (await request.json()) as Partial<AdminChapter>;
        posts.push(body);
        const chapter = {
          id: `new${posts.length}`,
          bookId: "b1",
          order: stored.chapters.length + 1,
          audioKey: null,
          externalAudioUrl: null,
          ...body,
        } as AdminChapter;
        stored = { ...stored, chapters: [...stored.chapters, chapter] };
        return ok({ chapter }, 201);
      }),
    );
    qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    qc.setQueryData(qk.admin.books.detail("b1"), stored);
    qc.setQueryData(qk.admin.books.list({}), {});
    qc.setQueryData(qk.permissions, { isSuperAdmin: true, permissions: [] });
    const view = render(
      <QueryClientProvider client={qc}>
        <Live />
      </QueryClientProvider>,
    );
    const user = userEvent.setup({ applyAccept: false });
    await user.click(screen.getByRole("button", { name: "Add chapter" }));
    return { user, ...view };
  }
  const submit = () => screen.getByRole("button", { name: "Add chapter" });
  const fileInput = () => screen.getByLabelText("Audio file");
  const length = () => screen.getByLabelText("Length");
  const unloads = () => fireEvent(window, new Event("beforeunload", { cancelable: true }));
  async function put(n: number) {
    await waitFor(() => expect(FakeXhr.all).toHaveLength(n));
    return FakeXhr.all[n - 1]!;
  }
  /** The metadata of the file or link picked last. */
  function metadata(duration: number) {
    const el = FakeAudio.all.at(-1)!;
    el.duration = duration;
    return act(async () => el.emit("loadedmetadata"));
  }

  it("upload flow", async () => {
    const { user } = await setup();
    expect(screen.getByLabelText("Title")).toHaveValue("Chapter 4");
    expect(screen.getByLabelText("Title")).toHaveFocus();
    expect(screen.getByText("MP3, M4A, AAC or OGG, up to 500 MB.")).toBeInTheDocument();
    expect(unloads()).toBe(true); // nothing entered yet
    expect(submit()).toBeDisabled();

    await user.upload(fileInput(), mp3());
    const xhr = await put(1);
    expect(presigns).toEqual([{ kind: "audio", bookId: "b1", contentType: "audio/mpeg", sizeBytes: 43_200_000 }]);
    xhr.progress(62);
    expect(screen.getByText("Uploading… 62%")).toBeInTheDocument();
    expect(screen.getByText("chapter-04.mp3 · 41.2 MB")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(unloads()).toBe(false);
    await metadata(2700.2);
    expect(length()).toHaveValue("45:00");
    expect(submit()).toBeDisabled();
    await xhr.finish();
    expect(await screen.findByText("Uploaded")).toBeInTheDocument();

    await user.click(submit());
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith("Chapter added."));
    expect(posts).toEqual([{ title: "Chapter 4", durationSec: 2700, audioKey: "audio/b1/new-1.mp3" }]);
    // Reset for the next one.
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Chapter 5"));
    expect(length()).toHaveValue("");
    expect(screen.queryByText("Uploaded")).toBeNull();
    expect(unloads()).toBe(true);
    expect(await screen.findByText("4 chapters · 1 h 57 min")).toBeInTheDocument();
    expect(qc.getQueryState(qk.admin.books.list({}))?.isInvalidated).toBe(true);
  });

  it("link mode", async () => {
    const { user } = await setup();
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    expect(submit()).toBeEnabled();
    await user.type(screen.getByLabelText("Audio URL"), "ftp://x.test/a.mp3");
    await user.click(submit());
    expect(await screen.findByText("Enter a link that starts with http:// or https://.")).toBeInTheDocument();
    expect(screen.getByText("Enter a length like 45:00 or 1:05:00.")).toBeInTheDocument();
    expect(FakeAudio.all).toHaveLength(0);
    await user.clear(screen.getByLabelText("Audio URL"));
    await user.type(screen.getByLabelText("Audio URL"), "https://x.test/a.mp3");
    await user.tab();
    await waitFor(() => expect(FakeAudio.all.at(-1)?.src).toBe("https://x.test/a.mp3"));
    await metadata(3900);
    expect(length()).toHaveValue("1:05:00");
    await user.click(submit());
    await waitFor(() =>
      expect(posts).toEqual([{ title: "Chapter 4", durationSec: 3900, externalAudioUrl: "https://x.test/a.mp3" }]),
    );
  });

  it("a file the API would refuse is never presigned", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), fileOf("a.wav", "audio/wav"));
    expect(await screen.findByText("Use an MP3, M4A, AAC or OGG file.")).toBeInTheDocument();
    await user.upload(fileInput(), fileOf("a.mp3", "audio/mpeg", 600_000_000));
    expect(await screen.findByText("This file is larger than 500 MB.")).toBeInTheDocument();
    expect(presigns).toEqual([]);
    expect(submit()).toBeDisabled();
  });

  it("cancel clears key", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    const first = await put(1);
    await user.click(screen.getByRole("button", { name: "Cancel upload" }));
    expect(first.aborted).toBe(true);
    expect(screen.queryByText(/Uploading/)).toBeNull();
    expect(screen.getByRole("button", { name: "Choose audio file" })).toHaveFocus();
    await first.finish(); // a late answer
    await user.type(length(), "45:00");
    expect(submit()).toBeDisabled();
    await user.type(length(), "{Enter}");
    expect(posts).toEqual([]);
    await user.upload(fileInput(), mp3("again.mp3"));
    await (await put(2)).finish();
    await waitFor(() => expect(submit()).toBeEnabled());
  });

  it("a second file replaces the first", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3("one.mp3"));
    const first = await put(1);
    await (async () => first.finish())();
    await screen.findByText("Uploaded");
    await user.upload(fileInput(), mp3("two.mp3"));
    expect(submit()).toBeDisabled(); // the first file's key is not used for the second
    await (await put(2)).finish();
    await screen.findByText("Uploaded");
    await user.type(length(), "1:00");
    await user.click(submit());
    await waitFor(() => expect(posts).toMatchObject([{ audioKey: "audio/b1/new-2.mp3" }]));
  });

  it("closing the panel aborts the upload and gives focus back", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    const xhr = await put(1);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(xhr.aborted).toBe(true);
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.getByRole("button", { name: "Add chapter" })).toHaveFocus();
    expect(unloads()).toBe(true);
  });

  it("a failed upload offers Try again, with a new URL", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    await (await put(1)).fail();
    expect(await screen.findByRole("alert")).toHaveTextContent("The upload didn't finish. Try again.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await (await put(2)).finish();
    expect(await screen.findByText("Uploaded")).toBeInTheDocument();
    expect(presigns).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a length that cannot be read is asked for, and a typed one is kept", async () => {
    const { user } = await setup();
    expect(screen.getByText("Filled in from the file. Use h:mm:ss or mm:ss.")).toBeInTheDocument();
    await user.upload(fileInput(), mp3());
    await put(1);
    await metadata(Infinity);
    expect(await screen.findByText("We couldn't read the length. Enter it yourself.")).toBeInTheDocument();
    expect(length()).toHaveValue("");

    await user.upload(fileInput(), mp3("two.mp3"));
    await put(2);
    await user.type(length(), "12:00");
    await metadata(2700);
    expect(length()).toHaveValue("12:00");
  });

  it.each(["INVALID_KEY", "AUDIO_KEY_IN_USE"])("%s asks for the file again", async (code) => {
    const { user } = await setup();
    server.use(http.post(`${API}/admin/books/b1/chapters`, () => fail(400, "x", code)));
    await user.upload(fileInput(), mp3());
    await (await put(1)).finish();
    await screen.findByText("Uploaded");
    await user.type(length(), "1:00");
    await user.click(submit());
    expect(await screen.findByText("The upload didn't finish. Upload the file again.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(screen.getByLabelText("Title")).toHaveValue("Chapter 4");
  });

  it("any other refusal shows the API's message and keeps the form", async () => {
    const { user } = await setup();
    server.use(http.post(`${API}/admin/books/b1/chapters`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    await user.type(screen.getByLabelText("Audio URL"), "https://x.test/a.mp3");
    await user.type(length(), "1:00");
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(qc.getQueryState(qk.permissions)?.isInvalidated).toBe(true);
    expect(screen.getByLabelText("Audio URL")).toHaveValue("https://x.test/a.mp3");
    expect(screen.getByText("3 chapters · 1 h 12 min")).toBeInTheDocument();
  });

  it("each source keeps its own length", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    await (await put(1)).finish();
    await metadata(2700);
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    expect(length()).toHaveValue(""); // the file's length says nothing about the link
    await user.type(screen.getByLabelText("Audio URL"), "https://x.test/a.mp3");
    await user.click(submit());
    expect(posts).toEqual([]);
    await metadata(3900);
    expect(length()).toHaveValue("1:05:00");
    await user.click(screen.getByRole("radio", { name: "Upload a file" }));
    expect(length()).toHaveValue("45:00");
    await user.click(submit());
    await waitFor(() => expect(posts).toMatchObject([{ durationSec: 2700, audioKey: "audio/b1/new-1.mp3" }]));
  });

  it("a length that arrives after the source was changed goes to its own source", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    await (await put(1)).finish();
    await screen.findByText("Uploaded");
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    await metadata(2700);
    expect(length()).toHaveValue("");
    await user.click(screen.getByRole("radio", { name: "Upload a file" }));
    expect(length()).toHaveValue("45:00");
  });

  it("another link needs its own length, also when it is sent with Enter", async () => {
    const { user } = await setup();
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    const link = screen.getByLabelText("Audio URL");
    await user.type(link, "https://x.test/a.mp3");
    await user.tab();
    await metadata(3900);
    await user.type(link, "?v=2{Enter}");
    expect(length()).toHaveValue("");
    expect(posts).toEqual([]);
  });

  it("Try again keeps the length and does not read the file again", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    const first = await put(1);
    await user.type(length(), "12:00");
    await first.fail();
    const reads = FakeAudio.all.length;
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Choose audio file" })).toHaveFocus();
    await (await put(2)).finish();
    await screen.findByText("Uploaded");
    expect(length()).toHaveValue("12:00");
    expect(FakeAudio.all).toHaveLength(reads);
  });

  it("INVALID_KEY keeps the length for the same file, and a different file gets its own", async () => {
    const { user } = await setup();
    server.use(http.post(`${API}/admin/books/b1/chapters`, () => fail(400, "x", "INVALID_KEY")));
    const file = mp3();
    await user.upload(fileInput(), file);
    await (await put(1)).finish();
    await screen.findByText("Uploaded");
    await user.type(length(), "1:00");
    await user.click(submit());
    await screen.findByText("The upload didn't finish. Upload the file again.");
    expect(length()).toHaveValue("1:00");
    const reads = FakeAudio.all.length;
    await user.upload(fileInput(), file);
    await (await put(2)).finish();
    expect(length()).toHaveValue("1:00");
    expect(FakeAudio.all).toHaveLength(reads);
    await user.upload(fileInput(), mp3("other.mp3"));
    await put(3);
    expect(length()).toHaveValue("");
    await metadata(Infinity);
    expect(length()).toHaveValue("");
  });

  it("a wrong pick keeps the finished upload", async () => {
    const { user } = await setup();
    await user.upload(fileInput(), mp3());
    await (await put(1)).finish();
    await metadata(2700);
    await user.upload(fileInput(), fileOf("a.wav", "audio/wav"));
    expect(await screen.findByText("Use an MP3, M4A, AAC or OGG file.")).toBeInTheDocument();
    expect(screen.getByText("Uploaded")).toBeInTheDocument();
    expect(length()).toHaveValue("45:00");
    await user.click(submit());
    await waitFor(() => expect(posts).toMatchObject([{ durationSec: 2700, audioKey: "audio/b1/new-1.mp3" }]));
  });

  it("title is required", async () => {
    const { user } = await setup({ chapters: [] });
    expect(screen.getByLabelText("Title")).toHaveValue("Chapter 1");
    await user.clear(screen.getByLabelText("Title"));
    await user.click(screen.getByRole("radio", { name: "Link to a file" }));
    await user.click(submit());
    expect(await screen.findByText("Enter a title.")).toBeInTheDocument();
    expect(posts).toEqual([]);
  });
});
