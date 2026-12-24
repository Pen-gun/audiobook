import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import { useMe } from "@/features/access-control/api/use-me";
import { useGate } from "@/features/auth/hooks/use-gate";
import type { BookDetail } from "@/lib/api-types";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { usePlayBook } from "./api/use-play-book";
import { BookmarkButton } from "./components/bookmark-button";
import { closePlayer, resetProgressSync, saveProgressNow, useProgressSync } from "./hooks/use-progress-sync";
import { usePlayRequest } from "./play-request";
import { initialState, usePlayer, wantsPlayback } from "./store";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const mkBook = (id: string, chapterIds: string[]) =>
  ({
    id,
    slug: `slug-${id}`,
    title: id,
    chapters: chapterIds.map((cid, i) => ({ id: cid, title: `Ch ${i + 1}`, order: i + 1, durationSec: 1000 })),
  }) as unknown as BookDetail;
const b1 = mkBook("b1", ["c1", "c2", "c3"]);
const b2 = mkBook("b2", ["b2c1", "b2c2"]);

const verified = {
  user: { id: "u1", name: "A", email: "a@x.com", image: null, emailVerified: true, isSuperAdmin: false },
};
const s = () => usePlayer.getState();
const realLoad = usePlayer.getState().load;
/** Replaces the store's `load` with a counting stub (restored in beforeEach). */
function stubLoad() {
  const fn = vi.fn();
  usePlayer.setState({ load: fn });
  return fn;
}

let qc: ReturnType<typeof makeQueryClient>;
let progressCalls: string[];
let puts: Array<{ bookId: string; body: { chapterId: string; positionSec: number } }>;
let putStatus: "ok" | "unavailable";
let progress: unknown;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

function Host() {
  useProgressSync();
  return null;
}

function setup(signedIn = true) {
  if (signedIn) qc.setQueryData(qk.me, verified);
  else server.use(http.get(`${API}/me`, () => fail(401, "Unauthenticated", "UNAUTHENTICATED")));
  return renderHook(() => usePlayBook(), { wrapper });
}

beforeEach(() => {
  qc = makeQueryClient({ onBanned: () => {} });
  progressCalls = [];
  puts = [];
  putStatus = "ok";
  progress = null;
  resetProgressSync();
  usePlayer.setState({ ...initialState, load: realLoad });
  useGate.setState({ state: { open: false } });
  vi.mocked(toast.error).mockClear();
  server.use(
    http.get(`${API}/progress/:bookId`, ({ params }) => {
      progressCalls.push(String(params.bookId));
      return ok({ progress });
    }),
    http.put(`${API}/progress/:bookId`, async ({ params, request }) => {
      puts.push({ bookId: String(params.bookId), body: (await request.json()) as never });
      return putStatus === "ok" ? ok({ progress: {} }) : fail(404, "Book is not available", "BOOK_UNAVAILABLE");
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("usePlayBook", () => {
  it("signed out play opens gate", async () => {
    const { result } = setup(false);
    await act(() => result.current.playBook(b1));
    expect(s().book).toBeNull();
    expect(useGate.getState().state).toMatchObject({ open: true, kind: "signup", reason: "play" });
  });

  it("resumes from progress", async () => {
    progress = { chapterId: "c2", positionSec: 300, completedAt: null };
    const { result } = setup();
    await act(() => result.current.playBook(b1));
    expect(s().book?.id).toBe("b1");
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(300);
    expect(s().status).toBe("loading");
    expect(s().autoplay).toBe(true);
  });

  it("completed progress restarts", async () => {
    progress = { chapterId: "c3", positionSec: 900, completedAt: "2026-01-01" };
    const { result } = setup();
    await act(() => result.current.playBook(b1));
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
  });

  it("explicit start wins", async () => {
    progress = { chapterId: "c2", positionSec: 300, completedAt: null };
    const { result } = setup();
    await act(() => result.current.playBook(b1, { chapterId: "c3", positionSec: 5 }));
    expect(progressCalls).toEqual([]);
    expect(s().chapterIndex).toBe(2);
    expect(s().position).toBe(5);
  });

  it("unknown progress chapter starts from the beginning", async () => {
    progress = { chapterId: "gone", positionSec: 300, completedAt: null };
    const { result } = setup();
    await act(() => result.current.playBook(b1));
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
  });

  it("unknown explicit start chapter starts from the beginning", async () => {
    const { result } = setup();
    await act(() => result.current.playBook(b1, { chapterId: "gone", positionSec: 77 }));
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
  });

  it("progress fetch failure still plays from the beginning, silently", async () => {
    server.use(http.get(`${API}/progress/:bookId`, () => fail(500, "boom", "INTERNAL")));
    const { result } = setup();
    await act(() => result.current.playBook(b1));
    expect(s().book?.id).toBe("b1");
    expect(s().chapterIndex).toBe(0);
    expect(s().position).toBe(0);
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("the latest press wins", () => {
    /** Answers each book after its delay; b1 is slow, b2 is fast. */
    function books(opts: { failB1?: boolean } = {}) {
      server.use(
        http.get(`${API}/books/:slug`, async ({ params }) => {
          const slow = params.slug === b1.slug;
          await new Promise((r) => setTimeout(r, slow ? 60 : 10));
          if (slow && opts.failB1) return fail(404, "nope", "NOT_FOUND");
          return ok({ book: slow ? b1 : b2 });
        }),
      );
    }

    it("across hook instances, a slow earlier press never replaces a later one", async () => {
      books();
      const first = setup().result;
      const second = setup().result;
      const load = vi.spyOn(usePlayer.getState(), "load");
      let a: Promise<void> = Promise.resolve();
      act(() => {
        a = first.current.playBook({ slug: b1.slug });
      });
      await waitFor(() => expect(second.current.pendingSlug).toBe(b1.slug));
      let b: Promise<void> = Promise.resolve();
      act(() => {
        b = second.current.playBook({ slug: b2.slug });
      });
      await waitFor(() => expect(first.current.pendingSlug).toBe(b2.slug));
      await act(() => b);
      expect(s().book?.id).toBe("b2");
      expect(first.current).toMatchObject({ pending: false, pendingSlug: null });
      await act(() => a);
      expect(s().book?.id).toBe("b2");
      expect(load).toHaveBeenCalledTimes(1);
    });

    it("a superseded press fails silently", async () => {
      books({ failB1: true });
      const { result } = setup();
      await act(() => Promise.all([result.current.playBook({ slug: b1.slug }), result.current.playBook({ slug: b2.slug })]));
      expect(s().book?.id).toBe("b2");
      expect(toast.error).not.toHaveBeenCalled();
    });

    it.each([
      ["signing out", () => applyIdentity(qc, null)],
      ["closing the player", () => closePlayer()],
    ])("%s drops a pending press, without a toast", async (_name, interrupt) => {
      books();
      const { result } = setup();
      let p: Promise<void> = Promise.resolve();
      act(() => {
        p = result.current.playBook({ slug: b1.slug });
      });
      await waitFor(() => expect(result.current.pending).toBe(true));
      act(() => interrupt());
      expect(result.current.pending).toBe(false);
      await act(() => p);
      expect(s().book).toBeNull();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe("a press still pending when the player host unmounts", () => {
    /** Presses Play on a slow book with the host mounted. */
    async function pressWithHost() {
      server.use(
        http.get(`${API}/books/:slug`, async () => {
          await new Promise((r) => setTimeout(r, 60));
          return ok({ book: b1 });
        }),
      );
      const { result } = setup();
      const host = render(<Host />, { wrapper });
      let press: Promise<void> = Promise.resolve();
      act(() => {
        press = result.current.playBook({ slug: b1.slug });
      });
      await waitFor(() => expect(result.current.pending).toBe(true));
      return { host, result, press: () => act(() => press) };
    }

    it("is dropped, so nothing loads into a store without an engine", async () => {
      const { host, result, press } = await pressWithHost();
      expect(s().status).toBe("idle");
      host.unmount();
      await waitFor(() => expect(result.current.pending).toBe(false));
      await press();
      expect(s()).toMatchObject({ status: "idle", book: null });
      expect(puts).toEqual([]);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("survives a remount in the same tick (StrictMode, Fast Refresh)", async () => {
      const { host, press } = await pressWithHost();
      host.unmount();
      render(<Host />, { wrapper });
      await press();
      expect(s().book?.id).toBe("b1");
      expect(wantsPlayback(s())).toBe(true);
    });
  });

  describe("a press that waits for me", () => {
    const other = { user: { ...verified.user, id: "u2", email: "b@x.com" } };
    /** `cached` is stale, so the press refetches me and gets `answer` after a moment. */
    function pressOn(cached: unknown, answer: () => ReturnType<typeof ok>) {
      if (cached !== undefined) qc.setQueryData(qk.me, cached, { updatedAt: 1 });
      server.use(
        http.get(`${API}/me`, async () => {
          await new Promise((r) => setTimeout(r, 40));
          return answer();
        }),
        http.get(`${API}/books/:slug`, () => ok({ book: b1 })),
      );
      const host = render(<Host />, { wrapper });
      const { result } = renderHook(() => usePlayBook(), { wrapper });
      const gates: unknown[] = [];
      const off = useGate.subscribe((g) => g.state.open && gates.push(g.state));
      let done: Promise<void> = Promise.resolve();
      act(() => {
        done = result.current.playBook({ slug: b1.slug });
      });
      return { host, result, gates, settled: async () => {
        await act(() => done);
        off();
      } };
    }
    const signedOut = () => fail(401, "Unauthenticated", "UNAUTHENTICATED");
    afterEach(() => window.history.pushState({}, "", "/"));

    it("signed in elsewhere: one press starts the book and shows nothing in between", async () => {
      qc.setQueryData(qk.home, "landing");
      const { result, gates, settled } = pressOn(null, () => ok(verified));
      const slugs: (string | null)[] = [];
      const off = usePlayRequest.subscribe((r) => slugs.push(r.slug));
      renderHook(() => useMe(), { wrapper }); // as in the navbar
      await settled();
      off();
      expect(s().book?.id).toBe("b1");
      expect(wantsPlayback(s())).toBe(true);
      expect(qc.getQueryData(qk.home)).toBeUndefined();
      expect(slugs).toEqual([null]); // pending until the book is loaded, without a gap
      expect(result.current.pending).toBe(false);
      expect(gates).toEqual([]);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("someone else signed in elsewhere: the press is dropped", async () => {
      const { gates, settled } = pressOn(verified, () => ok(other));
      await settled();
      expect(s().book).toBeNull();
      expect(gates).toEqual([]);
    });

    it("signed out elsewhere: the press ends in the sign-up gate", async () => {
      const { gates, settled } = pressOn(verified, signedOut);
      await settled();
      expect(s().book).toBeNull();
      expect(gates).toEqual([{ open: true, kind: "signup", reason: "play", returnTo: "/" }]);
    });

    it.each([
      ["signed out", signedOut],
      ["unverified", () => ok({ user: { ...verified.user, emailVerified: false } })],
      ["unreachable", () => fail(404, "nope")],
    ])("cancelled by leaving the listener pages, it opens nothing (%s)", async (_name, answer) => {
      const { host, result, gates, settled } = pressOn(undefined, answer);
      host.unmount();
      await waitFor(() => expect(result.current.pending).toBe(false));
      await settled();
      expect(gates).toEqual([]);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("the gate returns to the page where Play was pressed", async () => {
      window.history.pushState({}, "", "/books/x?a=1");
      const { gates, settled } = pressOn(undefined, signedOut);
      window.history.pushState({}, "", "/browse");
      await settled();
      expect(gates).toMatchObject([{ kind: "signup", returnTo: "/books/x?a=1" }]);
    });
  });

  it("two presses on the same book fetch and load it once", async () => {
    let fetches = 0;
    server.use(
      http.get(`${API}/books/:slug`, async () => {
        fetches += 1;
        await new Promise((r) => setTimeout(r, 30));
        return ok({ book: b1 });
      }),
    );
    const { result } = setup();
    const load = stubLoad();
    await act(async () => {
      await Promise.all([result.current.playBook({ slug: "x" }), result.current.playBook({ slug: "x" })]);
    });
    expect(fetches).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });

  it("same book seeks instead of reloading", async () => {
    const { result } = setup();
    usePlayer.getState().load(b1, { chapterId: "c1", positionSec: 10 });
    usePlayer.getState().setStatus("paused");
    const load = stubLoad();
    await act(() => result.current.playBook(b1, { chapterId: "c2", positionSec: 40 }));
    expect(load).not.toHaveBeenCalled();
    expect(s().chapterIndex).toBe(1);
    expect(s().position).toBe(40);
    expect(s().autoplay).toBe(true);
    expect(progressCalls).toEqual([]);
  });

  it.each(["playing", "paused", "loading"] as const)(
    "a start in the chapter that is already %s only seeks",
    async (status) => {
      const { result } = setup();
      usePlayer.getState().load(b1, { chapterId: "c2", positionSec: 10 });
      if (status !== "loading") usePlayer.getState().setStatus(status);
      usePlayer.getState().setDuration(900);
      await act(() => result.current.playBook(b1, { chapterId: "c2", positionSec: 40 }));
      // No reload: a reload would reset the duration and go through "loading".
      expect(s()).toMatchObject({ chapterIndex: 1, position: 40, duration: 900 });
      expect(s().status).toBe(status === "loading" ? "loading" : "playing");
      expect(wantsPlayback(s())).toBe(true);
    },
  );

  it("a resume place does not move a book that is already loaded", async () => {
    const { result } = setup();
    usePlayer.getState().load(b1, { chapterId: "c2", positionSec: 100 });
    usePlayer.getState().setPosition(120);
    usePlayer.getState().setStatus("paused");
    const load = stubLoad();
    await act(() => result.current.playBook(b1, { chapterId: "c1", positionSec: 5 }, { resume: true }));
    expect(load).not.toHaveBeenCalled();
    expect(s()).toMatchObject({ chapterIndex: 1, position: 120, status: "playing" });
  });

  it("a resume place starts a book that is not loaded where the listener left off", async () => {
    const { result } = setup();
    const load = stubLoad();
    await act(() => result.current.playBook(b1, { chapterId: "c2", positionSec: 100 }, { resume: true }));
    expect(load).toHaveBeenCalledWith(b1, { chapterId: "c2", positionSec: 100 });
  });

  it("a start in a chapter the loaded snapshot does not know reloads the book", async () => {
    const { result } = setup();
    usePlayer.getState().load(b1, { chapterId: "c1", positionSec: 0 });
    usePlayer.getState().setStatus("paused");
    const fresh = { ...b1, chapters: [...b1.chapters, { id: "c9", title: "New", order: 4, durationSec: 100 }] } as BookDetail;
    const load = stubLoad();
    await act(() => result.current.playBook(fresh, { chapterId: "c9", positionSec: 7 }));
    expect(load).toHaveBeenCalledWith(fresh, { chapterId: "c9", positionSec: 7 });
  });

  it("same book without start just resumes a paused player", async () => {
    const { result } = setup();
    usePlayer.getState().load(b1, {});
    usePlayer.getState().setStatus("paused");
    await act(() => result.current.playBook(b1));
    expect(s().status).toBe("playing");
    expect(progressCalls).toEqual([]);
  });

  it("slug target fetches book", async () => {
    let hit = "";
    server.use(
      http.get(`${API}/books/:slug`, ({ params }) => {
        hit = String(params.slug);
        return ok({ book: b1 });
      }),
    );
    const { result } = setup();
    await act(() => result.current.playBook({ slug: "the-silent-signal" }));
    expect(hit).toBe("the-silent-signal");
    expect(s().book?.id).toBe("b1");
  });

  it("404 on the book toasts and loads nothing", async () => {
    server.use(http.get(`${API}/books/:slug`, () => fail(404, "nope", "NOT_FOUND")));
    const { result } = setup();
    await act(() => result.current.playBook({ slug: "gone" }));
    expect(toast.error).toHaveBeenCalledWith("This book is no longer available.");
    expect(s().book).toBeNull();
    expect(result.current.pending).toBe(false);
  });

  it("pending is true while fetching", async () => {
    server.use(
      http.get(`${API}/books/:slug`, async () => {
        await new Promise((r) => setTimeout(r, 30));
        return ok({ book: b1 });
      }),
    );
    const { result } = setup();
    let p: Promise<void> = Promise.resolve();
    act(() => {
      p = result.current.playBook({ slug: "x" });
    });
    await waitFor(() => expect(result.current.pending).toBe(true));
    await act(() => p);
    expect(result.current.pending).toBe(false);
  });

  describe("book switch", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    });
    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });

    it("saves the old book before loading another", async () => {
      render(<Host />, { wrapper });
      const { result } = setup();
      usePlayer.getState().load(b1, { chapterId: "c2", positionSec: 100 });
      usePlayer.getState().setStatus("paused");
      await act(() => result.current.playBook(b2, { chapterId: "b2c1", positionSec: 0 }));
      await advance(50);
      expect(puts).toEqual([{ bookId: "b1", body: { chapterId: "c2", positionSec: 100 } }]);
      expect(s().book?.id).toBe("b2");
    });

    it("explicit replay clears the unavailable flag", async () => {
      render(<Host />, { wrapper });
      const { result } = setup();
      putStatus = "unavailable";
      usePlayer.getState().load(b1, {});
      usePlayer.getState().setStatus("paused");
      saveProgressNow("pause");
      await advance(50);
      saveProgressNow("pause");
      await advance(50);
      expect(puts).toHaveLength(1); // second one skipped: unavailable
      usePlayer.getState().close();
      putStatus = "ok";
      await act(() => result.current.playBook(b1, { chapterId: "c1", positionSec: 0 }));
      saveProgressNow("pause");
      await advance(50);
      expect(puts).toHaveLength(2);
    });

    it("a start in the loaded chapter saves the seek", async () => {
      render(<Host />, { wrapper });
      const { result } = setup();
      usePlayer.getState().load(b1, { chapterId: "c2", positionSec: 10 });
      usePlayer.getState().setStatus("playing");
      await act(() => result.current.playBook(b1, { chapterId: "c2", positionSec: 400 }));
      await advance(1100);
      expect(puts).toEqual([{ bookId: "b1", body: { chapterId: "c2", positionSec: 400 } }]);
    });

    it("book switch cancels the pending seek timer", async () => {
      render(<Host />, { wrapper });
      const { result } = setup();
      usePlayer.getState().load(b1, {});
      usePlayer.getState().setStatus("paused");
      act(() => usePlayer.getState().seek(500)); // schedules a debounced seek save
      await act(() => result.current.playBook(b2, { chapterId: "b2c1", positionSec: 0 }));
      await advance(2000);
      expect(puts.filter((p) => p.bookId === "b2")).toEqual([]);
    });
  });
});

describe("BookmarkButton", () => {
  let posts: unknown[];
  let patches: unknown[];

  beforeEach(() => {
    posts = [];
    patches = [];
    server.use(
      http.post(`${API}/bookmarks`, async ({ request }) => {
        posts.push(await request.json());
        return ok({ bookmark: { id: "bm1", note: null } }, 201);
      }),
      http.patch(`${API}/bookmarks/:id`, async ({ request }) => {
        patches.push(await request.json());
        return ok({ bookmark: { id: "bm1", note: "x" } });
      }),
    );
    qc.setQueryData(qk.me, verified);
    usePlayer.getState().load(b1, { chapterId: "c2", positionSec: 724.6 });
    usePlayer.getState().setStatus("paused");
  });

  it("signed out bookmark opens the gate and does not POST", async () => {
    const user = userEvent.setup();
    qc.setQueryData(qk.me, null); // a change of user, which closes the player
    usePlayer.getState().load(b1, {});
    usePlayer.getState().setStatus("paused");
    render(<BookmarkButton />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Add bookmark" }));
    await waitFor(() =>
      expect(useGate.getState().state).toMatchObject({ open: true, kind: "signup", reason: "bookmark" }),
    );
    expect(posts).toEqual([]);
  });

  it("a double click while the gate check is pending adds one bookmark", async () => {
    qc.removeQueries({ queryKey: qk.me });
    server.use(
      http.get(`${API}/me`, async () => {
        await new Promise((r) => setTimeout(r, 40));
        return ok(verified);
      }),
    );
    render(<BookmarkButton />, { wrapper });
    const button = screen.getByRole("button", { name: "Add bookmark" });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText("Bookmark added at 12:04");
    expect(posts).toHaveLength(1);
    // And it is usable again afterwards.
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(button);
    await waitFor(() => expect(posts).toHaveLength(2));
  });

  it("returns focus to the button when closed", async () => {
    const user = userEvent.setup();
    render(<BookmarkButton />, { wrapper });
    const button = screen.getByRole("button", { name: "Add bookmark" });
    await user.click(button);
    await screen.findByText("Bookmark added at 12:04");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("ties the counter to the textarea and disables Save note while empty", async () => {
    const user = userEvent.setup();
    render(<BookmarkButton />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Add bookmark" }));
    const box = await screen.findByLabelText("Note (optional)");
    const counter = screen.getByText("0/500");
    expect(box.getAttribute("aria-describedby")).toBe(counter.id);
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    await user.type(box, "   ");
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    await user.type(box, "x");
    expect(screen.getByRole("button", { name: "Save note" })).toBeEnabled();
  });

  it("is disabled with nothing loaded", () => {
    usePlayer.setState({ ...initialState });
    render(<BookmarkButton />, { wrapper });
    expect(screen.getByRole("button", { name: "Add bookmark" })).toBeDisabled();
  });

  it("bookmark adds then saves note", async () => {
    const user = userEvent.setup();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    render(<BookmarkButton />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Add bookmark" }));
    expect(await screen.findByText("Bookmark added at 12:04")).toBeInTheDocument();
    expect(posts).toEqual([{ bookId: "b1", chapterId: "c2", positionSec: 724 }]);
    await user.type(screen.getByLabelText("Note (optional)"), "great line");
    await user.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(patches).toEqual([{ note: "great line" }]));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: qk.bookmarks("b1") });
  });

  it("Done closes the popover", async () => {
    const user = userEvent.setup();
    render(<BookmarkButton />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Add bookmark" }));
    await screen.findByText("Bookmark added at 12:04");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByText("Bookmark added at 12:04")).toBeNull());
  });

  it("note max 500", async () => {
    const user = userEvent.setup();
    render(<BookmarkButton />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Add bookmark" }));
    const box = await screen.findByLabelText("Note (optional)");
    fireEvent.change(box, { target: { value: "a".repeat(600) } });
    expect(screen.getByText("500/500")).toBeInTheDocument();
    expect((box as HTMLTextAreaElement).value).toHaveLength(500);
  });
});
