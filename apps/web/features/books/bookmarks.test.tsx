import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type RequestHandler } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGate } from "@/features/auth/hooks/use-gate";
import { initialState, usePlayer } from "@/features/player/store";
import type { Bookmark } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { detailFixture } from "./book-fixtures";
import { listener, renderBook } from "./test-utils";

const h = vi.hoisted(() => ({ playBook: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/books/the-silent-signal", useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: false, pendingSlug: null }),
}));

const book = detailFixture;
const mark = (over: Partial<Bookmark> = {}): Bookmark => ({
  id: "m1",
  userId: "u1",
  bookId: book.id,
  chapterId: "c1",
  positionSec: 724,
  note: "Where it starts",
  createdAt: "2026-03-12T10:00:00.000Z",
  ...over,
});

const base = [
  http.get(`${API}/progress/:id`, () => ok({ progress: null })),
  http.get(`${API}/library/:id`, () => ok({ saved: false })),
];
const serve = (items: Bookmark[]) => http.get(`${API}/bookmarks`, () => ok({ bookmarks: items }));
const setup = (items: Bookmark[], extra: RequestHandler[] = []) =>
  renderBook({ me: listener, handlers: [...extra, ...base, serve(items)] });

beforeEach(() => {
  h.playBook.mockReset();
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
  usePlayer.setState({ ...initialState });
  useGate.setState({ state: { open: false } });
});

async function openMenu(row: HTMLElement, item: string) {
  await userEvent.click(within(row).getByRole("button", { name: "Bookmark options" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}
const firstRow = async () => (await screen.findByText(/^Ch\. [\d—]+ · /)).closest("li")!;

describe("bookmarks section", () => {
  it("hidden when signed out", () => {
    renderBook();
    expect(screen.queryByRole("heading", { name: "Your bookmarks" })).not.toBeInTheDocument();
  });

  it("lists bookmarks with the chapter, the place and the note", async () => {
    setup([mark()]);
    expect(await screen.findByText("Ch. 1 · 12:04")).toBeInTheDocument();
    expect(screen.getByText("Where it starts")).toBeInTheDocument();
  });

  it("a bookmark whose chapter is gone shows Ch. — and can still be deleted", async () => {
    let deleted = false;
    setup([mark({ chapterId: "gone" })], [
      http.delete(`${API}/bookmarks/:id`, () => {
        deleted = true;
        return new Response(null, { status: 204 });
      }),
    ]);
    const label = await screen.findByText("Ch. — · 12:04");
    await openMenu(label.closest("li")!, "Delete bookmark");
    await waitFor(() => expect(deleted).toBe(true));
  });

  it("play from bookmark", async () => {
    setup([mark()]);
    await userEvent.click(await screen.findByRole("button", { name: "Play bookmark: Ch. 1 · 12:04" }));
    expect(h.playBook).toHaveBeenCalledWith(book, { chapterId: "c1", positionSec: 724 });
  });

  it("empty and error states", async () => {
    setup([]);
    expect(await screen.findByText("No bookmarks yet. Use the bookmark button in the player to mark a moment.")).toBeInTheDocument();
  });

  it("error: says so and Try again loads them", async () => {
    let calls = 0;
    renderBook({
      me: listener,
      handlers: [
        ...base,
        http.get(`${API}/bookmarks`, () => {
          calls += 1;
          return calls === 1 ? fail(400, "no") : ok({ bookmarks: [mark()] });
        }),
      ],
    });
    expect(await screen.findByText("We couldn't load your bookmarks.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ch. 1 · 12:04")).toBeInTheDocument();
  });

  it("a bookmark added in the player appears without a reload", async () => {
    let items: Bookmark[] = [];
    const { qc } = renderBook({
      me: listener,
      handlers: [...base, http.get(`${API}/bookmarks`, () => ok({ bookmarks: items }))],
    });
    await screen.findByText(/No bookmarks yet/);
    items = [mark({ note: null })];
    // The player's bookmark button invalidates exactly this key.
    await qc.invalidateQueries({ queryKey: qk.bookmarks(book.id) });
    expect(await screen.findByText("Ch. 1 · 12:04")).toBeInTheDocument();
  });
});

describe("edit note", () => {
  it("sends the note and closes", async () => {
    let body: unknown;
    let items = [mark()];
    setup(items, [
      http.get(`${API}/bookmarks`, () => ok({ bookmarks: items })),
      http.patch(`${API}/bookmarks/:id`, async ({ request }) => {
        body = await request.json();
        items = [mark({ note: "New note" })];
        return ok({ bookmark: items[0] });
      }),
    ]);
    const row = await firstRow();
    await openMenu(row, "Edit note");
    const field = screen.getByRole("textbox", { name: /Note for/ });
    expect(field).toHaveValue("Where it starts");
    await userEvent.clear(field);
    await userEvent.type(field, "New note");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(body).toEqual({ note: "New note" }));
    expect(await screen.findByText("New note")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Note for/ })).not.toBeInTheDocument();
  });

  it("clearing the note sends null", async () => {
    let body: unknown;
    setup([mark()], [
      http.patch(`${API}/bookmarks/:id`, async ({ request }) => {
        body = await request.json();
        return ok({ bookmark: mark({ note: null }) });
      }),
    ]);
    await openMenu(await firstRow(), "Edit note");
    await userEvent.clear(screen.getByRole("textbox", { name: /Note for/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(body).toEqual({ note: null }));
  });

  it("the note is limited to 500 characters", async () => {
    setup([mark({ note: null })]);
    await openMenu(await firstRow(), "Edit note");
    const field = screen.getByRole("textbox", { name: /Note for/ });
    await userEvent.click(field);
    await userEvent.paste("x".repeat(600));
    expect((field as HTMLTextAreaElement).value).toHaveLength(500);
    expect(screen.getByText("500/500")).toBeInTheDocument();
  });

  it("a failed save keeps the typed text, shows the error and allows a retry", async () => {
    let calls = 0;
    setup([mark()], [
      http.patch(`${API}/bookmarks/:id`, () => {
        calls += 1;
        return calls === 1 ? fail(500, "Could not save the note") : ok({ bookmark: mark({ note: "Typed" }) });
      }),
    ]);
    await openMenu(await firstRow(), "Edit note");
    const field = screen.getByRole("textbox", { name: /Note for/ });
    await userEvent.clear(field);
    await userEvent.type(field, "Typed");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the note");
    expect(field).toHaveValue("Typed");
    expect(toast.error).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: /Note for/ })).not.toBeInTheDocument());
  });

  it("a double click on Save sends one request", async () => {
    let calls = 0;
    setup([mark()], [
      http.patch(`${API}/bookmarks/:id`, async () => {
        calls += 1;
        await delay(50);
        return ok({ bookmark: mark() });
      }),
    ]);
    await openMenu(await firstRow(), "Edit note");
    await userEvent.dblClick(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: /Note for/ })).not.toBeInTheDocument());
    expect(calls).toBe(1);
  });

  it("Cancel discards the edit", async () => {
    setup([mark()]);
    await openMenu(await firstRow(), "Edit note");
    await userEvent.type(screen.getByRole("textbox", { name: /Note for/ }), " more");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: /Note for/ })).not.toBeInTheDocument();
    expect(screen.getByText("Where it starts")).toBeInTheDocument();
  });
});

describe("delete", () => {
  it("deletes and says so", async () => {
    let items = [mark()];
    setup(items, [
      http.get(`${API}/bookmarks`, () => ok({ bookmarks: items })),
      http.delete(`${API}/bookmarks/:id`, () => {
        items = [];
        return new Response(null, { status: 204 });
      }),
    ]);
    await openMenu(await firstRow(), "Delete bookmark");
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Bookmark deleted."));
    expect(await screen.findByText(/No bookmarks yet/)).toBeInTheDocument();
  });

  it("a failed delete leaves the bookmark in place and says so", async () => {
    setup([mark()], [http.delete(`${API}/bookmarks/:id`, () => fail(500, "Could not delete the bookmark"))]);
    await openMenu(await firstRow(), "Delete bookmark");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not delete the bookmark"));
    expect(screen.getByText("Where it starts")).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalledWith("Bookmark deleted.");
  });
});
