import { QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { http } from "msw";
import { StrictMode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import type { BookDetail } from "@/lib/api-types";
import { keepalivePut } from "@/lib/keepalive";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { initialState, usePlayer } from "../store";
import { closePlayer, resetProgressSync, useProgressSync } from "./use-progress-sync";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/keepalive", () => ({ keepalivePut: vi.fn() }));

const book = {
  id: "b1",
  slug: "b1",
  title: "Book",
  chapters: [1, 2, 3].map((n) => ({ id: `c${n}`, title: `Ch ${n}`, order: n, durationSec: 1000 })),
} as unknown as BookDetail;

const s = () => usePlayer.getState();

function Host() {
  useProgressSync();
  return null;
}

let puts: Array<{ bookId: string; body: { chapterId: string; positionSec: number } }>;
let putStatus: "ok" | "unavailable";

function mount() {
  const qc = makeQueryClient({ onBanned: () => {} });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={qc}>
      <Host />
    </QueryClientProvider>,
  );
  return { qc, invalidate, ...view };
}

const invalidatedKeys = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => (c[0] as { queryKey: unknown }).queryKey);

/** Advance fake time asynchronously so fetch promises resolve between ticks. */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  puts = [];
  putStatus = "ok";
  resetProgressSync();
  usePlayer.setState({ ...initialState });
  vi.mocked(keepalivePut).mockClear();
  vi.mocked(toast.error).mockClear();
  server.use(
    http.put(`${API}/progress/:bookId`, async ({ params, request }) => {
      puts.push({ bookId: String(params.bookId), body: (await request.json()) as never });
      return putStatus === "ok" ? ok({ progress: {} }) : fail(404, "Book is not available", "BOOK_UNAVAILABLE");
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

function startPlaying(position = 10.7) {
  act(() => {
    s().load(book, { chapterId: "c1", positionSec: position });
    s().setStatus("playing");
  });
}

describe("useProgressSync", () => {
  it("puts every 15s while playing, flooring position", async () => {
    mount();
    startPlaying(10.7);
    await advance(31_000);
    expect(puts).toHaveLength(2);
    expect(puts[0]).toEqual({ bookId: "b1", body: { chapterId: "c1", positionSec: 10 } });
  });

  it("puts on pause but not on loading -> paused", async () => {
    mount();
    startPlaying();
    act(() => s().pause());
    await advance(10);
    expect(puts).toHaveLength(1);
    act(() => {
      s().setStatus("loading");
      s().setStatus("paused");
    });
    await advance(10);
    expect(puts).toHaveLength(1);
  });

  it("debounces seeks by 1s", async () => {
    mount();
    startPlaying(10);
    act(() => s().seek(100));
    await advance(200);
    act(() => s().seek(200));
    await advance(200);
    act(() => s().seek(300));
    await advance(900);
    expect(puts).toHaveLength(0);
    await advance(200);
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body.positionSec).toBe(300);
  });

  it.each([
    ["the chapter changes", () => s().nextChapter(), { chapterId: "c2", positionSec: 0 }],
    ["the book ends", () => s().onChapterEnded(), null],
  ])("a pending seek save is dropped when %s, which saves at once", async (_name, action, saved) => {
    mount();
    act(() => {
      s().load(book, { chapterId: saved ? "c1" : "c3", positionSec: 10 });
      s().setStatus("playing");
    });
    act(() => s().seek(900));
    act(() => void action());
    await advance(2000);
    expect(puts.map((p) => p.body)).toEqual([saved ?? { chapterId: "c3", positionSec: 1000 }]);
  });

  it("does not treat timeupdate drift as a seek", async () => {
    mount();
    startPlaying(10);
    act(() => s().setPosition(10.5));
    act(() => s().setPosition(11));
    await advance(2000);
    expect(puts).toHaveLength(0);
  });

  it("chapter change puts and invalidates", async () => {
    const { invalidate } = mount();
    startPlaying();
    act(() => s().nextChapter());
    await advance(10);
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ chapterId: "c2", positionSec: 0 });
    const keys = invalidatedKeys(invalidate);
    expect(keys).toContainEqual(qk.progress.book("b1"));
    expect(keys).toContainEqual(qk.home);
    expect(keys).toContainEqual(qk.progress.list("in_progress"));
  });

  it("saves at the end of the book and invalidates the finished list", async () => {
    const { invalidate } = mount();
    startPlaying();
    act(() => s().goToChapter(2, 0));
    act(() => s().setStatus("playing"));
    await advance(10);
    puts.length = 0;
    act(() => s().onChapterEnded());
    await advance(10);
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ chapterId: "c3", positionSec: 1000 });
    expect(invalidatedKeys(invalidate)).toContainEqual(qk.progress.list("finished"));
  });

  it("a seek back from the end of the book is saved", async () => {
    mount();
    startPlaying();
    act(() => s().goToChapter(2, 0));
    act(() => s().setStatus("playing"));
    act(() => s().onChapterEnded());
    await advance(10);
    puts.length = 0;
    act(() => s().skip(-15));
    await advance(1100);
    expect(puts).toEqual([{ bookId: "b1", body: { chapterId: "c3", positionSec: 985 } }]);
  });

  it("closePlayer saves before resetting", async () => {
    mount();
    startPlaying(42.9);
    act(() => closePlayer());
    await advance(10);
    expect(s().book).toBeNull();
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ chapterId: "c1", positionSec: 42 });
  });

  it("saves once and goes idle when the host unmounts mid-playback", async () => {
    const { unmount } = mount();
    startPlaying(42.9);
    unmount();
    await advance(10);
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ chapterId: "c1", positionSec: 42 });
    expect(s().status).toBe("idle");
    expect(s().book).toBeNull();
  });

  it("an effect re-run (StrictMode double mount) does not close a loaded player", async () => {
    const qc = makeQueryClient({ onBanned: () => {} });
    render(
      <StrictMode>
        <QueryClientProvider client={qc}>
          <Host />
        </QueryClientProvider>
      </StrictMode>,
    );
    startPlaying(42.9);
    await advance(10);
    expect(s().status).toBe("playing");
    expect(puts).toHaveLength(0);
  });

  it("a remount right after cleanup keeps the player loaded", async () => {
    const qc = makeQueryClient({ onBanned: () => {} });
    const tree = (
      <QueryClientProvider client={qc}>
        <Host />
      </QueryClientProvider>
    );
    const { unmount } = render(tree);
    startPlaying(42.9);
    unmount();
    render(tree);
    await advance(10);
    expect(s().status).toBe("playing");
    expect(puts).toHaveLength(0);
  });

  it("does not put while idle", async () => {
    mount();
    await advance(31_000);
    expect(puts).toHaveLength(0);
  });

  it("pagehide uses keepalive", () => {
    mount();
    startPlaying(5.5);
    window.dispatchEvent(new Event("pagehide"));
    expect(keepalivePut).toHaveBeenCalledWith("/api/progress/b1", { chapterId: "c1", positionSec: 5 });
  });

  it("stops syncing on BOOK_UNAVAILABLE without a toast", async () => {
    putStatus = "unavailable";
    mount();
    startPlaying();
    await advance(16_000);
    expect(puts).toHaveLength(1);
    await advance(30_000);
    expect(puts).toHaveLength(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("an identity change (sign-out, ban) closes the player without saving", async () => {
    const { qc } = mount();
    startPlaying(42.9);
    act(() => applyIdentity(qc, null));
    await advance(31_000);
    expect(s().status).toBe("idle");
    expect(puts).toHaveLength(0);
  });

  it("a book that was unavailable for one user syncs again for the next", async () => {
    putStatus = "unavailable";
    const { qc } = mount();
    startPlaying();
    await advance(16_000);
    expect(puts).toHaveLength(1);
    act(() => applyIdentity(qc, null));
    putStatus = "ok";
    startPlaying();
    await advance(16_000);
    expect(puts).toHaveLength(2);
  });
});
