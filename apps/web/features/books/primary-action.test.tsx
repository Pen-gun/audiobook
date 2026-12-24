import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import { useGate } from "@/features/auth/hooks/use-gate";
import { initialState, usePlayer } from "@/features/player/store";
import type { ProgressRow } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { detailFixture } from "./book-fixtures";
import { primaryActionState } from "./primary-action";
import { listener, renderBook } from "./test-utils";

const h = vi.hoisted(() => ({ playBook: vi.fn(), pendingSlug: null as string | null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/books/the-silent-signal", useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: h.pendingSlug !== null, pendingSlug: h.pendingSlug }),
}));

const book = detailFixture;
const progress = (over: Partial<ProgressRow> = {}): ProgressRow => ({
  id: "p1",
  userId: "u1",
  bookId: book.id,
  chapterId: "c2",
  positionSec: 300,
  completedAt: null,
  updatedAt: "2026-03-12T10:00:00.000Z",
  ...over,
});
const idle = { bookId: null, status: "idle" } as const;

beforeEach(() => {
  h.playBook.mockReset();
  h.pendingSlug = null;
  usePlayer.setState({ ...initialState });
  useGate.setState({ state: { open: false } });
  vi.mocked(toast.error).mockClear();
});
afterEach(() => usePlayer.setState({ ...initialState }));

describe("primaryActionState", () => {
  const cases: [string, Parameters<typeof primaryActionState>[0], string][] = [
    ["no progress", { book, progress: null, player: idle }, "Start listening"],
    ["in progress", { book, progress: progress(), player: idle }, "Resume · Ch. 2, 5:00"],
    ["completed", { book, progress: progress({ completedAt: "2026-03-13T10:00:00.000Z" }), player: idle }, "Listen again"],
    ["playing", { book, progress: null, player: { bookId: book.id, status: "playing" } }, "Pause"],
    ["loaded and paused", { book, progress: progress(), player: { bookId: book.id, status: "paused" } }, "Resume"],
    ["another book playing", { book, progress: null, player: { bookId: "other", status: "playing" } }, "Start listening"],
    ["premium", { book: { ...book, accessLevel: "PREMIUM" }, progress: null, player: idle }, "Not available yet"],
    ["no chapters", { book: { ...book, chapters: [] }, progress: null, player: idle }, "No audio yet"],
    [
      "a finished book still loaded",
      { book, progress: progress({ completedAt: "2026-03-13T10:00:00.000Z" }), player: { bookId: book.id, status: "ended" } },
      "Listen again",
    ],
  ];
  it.each(cases)("%s", (_name, input, label) => {
    expect(primaryActionState(input).label).toBe(label);
  });

  it("stale chapter id falls back", () => {
    expect(primaryActionState({ book, progress: progress({ chapterId: "deleted" }), player: idle }).label).toBe(
      "Start listening",
    );
  });
});

const serveProgress = (row: ProgressRow | null) => http.get(`${API}/progress/:id`, () => ok({ progress: row }));
const serveSaved = (saved: boolean) => http.get(`${API}/library/:id`, () => ok({ saved }));

describe("primary action button", () => {
  it("starts the book", async () => {
    renderBook({ me: listener, handlers: [serveProgress(null), serveSaved(false)] });
    await userEvent.click(await screen.findByRole("button", { name: "Start listening" }));
    expect(h.playBook).toHaveBeenCalledWith(book);
  });

  it("resumes: the label names the chapter and the place", async () => {
    renderBook({ me: listener, handlers: [serveProgress(progress()), serveSaved(false)] });
    await userEvent.click(await screen.findByRole("button", { name: "Resume · Ch. 2, 5:00" }));
    expect(h.playBook).toHaveBeenCalledWith(book);
  });

  it("listen again starts chapter 1 at 0", async () => {
    renderBook({
      me: listener,
      handlers: [serveProgress(progress({ completedAt: "2026-03-13T10:00:00.000Z" })), serveSaved(false)],
    });
    await userEvent.click(await screen.findByRole("button", { name: "Listen again" }));
    expect(h.playBook).toHaveBeenCalledWith(book, { chapterId: "c1", positionSec: 0 });
  });

  it("a finished book that is still loaded also starts again from chapter 1", async () => {
    usePlayer.setState({ book, status: "ended" });
    renderBook({
      me: listener,
      handlers: [serveProgress(progress({ completedAt: "2026-03-13T10:00:00.000Z" })), serveSaved(false)],
    });
    await userEvent.click(await screen.findByRole("button", { name: "Listen again" }));
    expect(h.playBook).toHaveBeenCalledWith(book, { chapterId: "c1", positionSec: 0 });
  });

  it("shows Pause while this book plays and pauses it; Resume when loaded and paused", async () => {
    const pause = vi.fn();
    const play = vi.fn();
    usePlayer.setState({ book, status: "playing", pause, play });
    renderBook({ handlers: [] });
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(pause).toHaveBeenCalled();
    expect(h.playBook).not.toHaveBeenCalled();
  });

  it("Resume on a loaded, paused book plays it", async () => {
    const play = vi.fn();
    usePlayer.setState({ book, status: "paused", play });
    renderBook({ me: listener, handlers: [serveProgress(progress()), serveSaved(false)] });
    await userEvent.click(await screen.findByRole("button", { name: "Resume" }));
    expect(play).toHaveBeenCalled();
    expect(h.playBook).not.toHaveBeenCalled();
  });

  it("premium is disabled with a caption; no chapters is disabled", () => {
    renderBook({ book: { ...book, accessLevel: "PREMIUM" } });
    expect(screen.getByRole("button", { name: "Not available yet" })).toBeDisabled();
    expect(screen.getByText("This book isn't available to stream yet.")).toBeInTheDocument();
  });

  it("no chapters: No audio yet is disabled", () => {
    renderBook({ book: { ...book, chapters: [] } });
    expect(screen.getByRole("button", { name: "No audio yet" })).toBeDisabled();
  });

  it("while progress loads the button is busy and a press waits for it", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    renderBook({
      me: listener,
      handlers: [
        http.get(`${API}/progress/:id`, async () => {
          await gate;
          return ok({ progress: progress({ completedAt: "2026-03-13T10:00:00.000Z" }) });
        }),
        serveSaved(false),
      ],
    });
    const button = screen.getByRole("button", { name: "Start listening" });
    expect(button).toHaveAttribute("aria-busy", "true");
    const click = userEvent.click(button);
    expect(h.playBook).not.toHaveBeenCalled();
    release();
    await click;
    await waitFor(() => expect(h.playBook).toHaveBeenCalledWith(book, { chapterId: "c1", positionSec: 0 }));
  });

  it("a progress error behaves as no progress", async () => {
    renderBook({ me: listener, handlers: [http.get(`${API}/progress/:id`, () => fail(400, "bad")), serveSaved(false)] });
    await userEvent.click(await screen.findByRole("button", { name: "Start listening" }));
    expect(h.playBook).toHaveBeenCalledWith(book);
  });

  it("shows the spinner while this book's play is pending, and has one button, not nested ones", async () => {
    h.pendingSlug = book.slug;
    renderBook({ me: listener, handlers: [serveProgress(null), serveSaved(false)] });
    const button = await screen.findByRole("button", { name: "Start listening" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("button")).toBeNull();
  });
});

describe("library toggle", () => {
  it("signed out: opens the gate", async () => {
    renderBook();
    await userEvent.click(screen.getByRole("button", { name: "Add to library" }));
    expect(await screen.findByRole("heading", { name: "Sign up to keep a library" })).toBeInTheDocument();
  });

  /** Saved is read once; every later read hangs, so only the rollback itself can change the button. The PUT waits for `release`. */
  function gatedPut(respond: () => Response) {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let reads = 0;
    return {
      release: () => release(),
      handlers: [
        serveProgress(null),
        http.get(`${API}/library/:id`, () => {
          reads += 1;
          return reads === 1 ? ok({ saved: false }) : delay("infinite");
        }),
        http.put(`${API}/library/:id`, async () => {
          await gate;
          return respond();
        }),
      ],
    };
  }

  it("is optimistic: pressed before the response", async () => {
    const put = gatedPut(() => ok({ saved: true }));
    renderBook({ me: listener, handlers: put.handlers });
    const button = await screen.findByRole("button", { name: "Add to library" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    // The API has not answered, and the shelf read is held: only the optimistic update can show this.
    expect(await screen.findByRole("button", { name: "In your library" })).toHaveAttribute("aria-pressed", "true");
    put.release();
  });

  it("removes with DELETE", async () => {
    let deleted = false;
    renderBook({
      me: listener,
      handlers: [
        serveProgress(null),
        http.get(`${API}/library/:id`, () => ok({ saved: !deleted })),
        http.delete(`${API}/library/:id`, () => {
          deleted = true;
          return new Response(null, { status: 204 });
        }),
      ],
    });
    await userEvent.click(await screen.findByRole("button", { name: "In your library" }));
    expect(await screen.findByRole("button", { name: "Add to library" })).toHaveAttribute("aria-pressed", "false");
    expect(deleted).toBe(true);
  });

  it("library 404 reverts", async () => {
    const put = gatedPut(() => fail(404, "Book not found", "BOOK_NOT_FOUND"));
    renderBook({ me: listener, handlers: put.handlers });
    await userEvent.click(await screen.findByRole("button", { name: "Add to library" }));
    expect(await screen.findByRole("button", { name: "In your library" })).toBeInTheDocument();
    put.release();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Book not found"));
    expect(await screen.findByRole("button", { name: "Add to library" })).toHaveAttribute("aria-pressed", "false");
  });

  it("reverts on a 500", async () => {
    const put = gatedPut(() => fail(500, "Server error"));
    renderBook({ me: listener, handlers: put.handlers });
    await userEvent.click(await screen.findByRole("button", { name: "Add to library" }));
    expect(await screen.findByRole("button", { name: "In your library" })).toBeInTheDocument();
    put.release();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Add to library" })).toHaveAttribute("aria-pressed", "false");
  });

  it("a failure after the user changed does not restore the previous user's data", async () => {
    const other = { ...listener, user: { ...listener.user, id: "u2", name: "Bea" } };
    let saved = false;
    const { qc } = renderBook({
      me: listener,
      handlers: [
        serveProgress(null),
        http.get(`${API}/library/:id`, () => ok({ saved })),
        http.put(`${API}/library/:id`, async () => {
          await delay(80);
          return fail(500, "Server error");
        }),
      ],
    });
    await userEvent.click(await screen.findByRole("button", { name: "Add to library" }));
    saved = true; // what the new user has
    applyIdentity(qc, other);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "In your library" })).toBeInTheDocument();
    expect(qc.getQueryData(qk.library.saved(book.id))).toEqual({ saved: true });
  });
});
