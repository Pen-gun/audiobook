import type { BookCard } from "@audiobook/shared";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type RequestHandler } from "msw";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { makeQueryClient } from "@/lib/query-client";
import { bookFixture } from "@/test/fixtures/book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ me: null as unknown, playBook: vi.fn(), pendingSlug: null as string | null, redirect: vi.fn(), replace: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "a=1" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    h.redirect(url);
    throw new Error("NEXT_REDIRECT");
  },
  useRouter: () => ({ replace: h.replace }),
  usePathname: () => "/library",
}));
vi.mock("@/lib/server/session", () => ({ getServerMe: async () => h.me }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: h.pendingSlug !== null, pendingSlug: h.pendingSlug }),
}));

import Page from "@/app/(main)/library/page";
import { LibraryView } from "./components/library-view";
import type { ShelfItem } from "./shelves";

const ada = {
  user: { id: "u1", name: "Ada", email: "ada@e2e.test", image: null, emailVerified: true, isSuperAdmin: false },
  roles: [],
};

const book = (n: number, over: Partial<BookCard> = {}): BookCard => ({
  ...bookFixture,
  id: `b${n}`,
  slug: `book-${n}`,
  title: n === 1 ? "Moby-Dick" : `Book ${n}`,
  ...over,
});
const saved = (n: number, over: Partial<ShelfItem> = {}): ShelfItem => ({ book: book(n), available: true, ...over });
const page = (items: ShelfItem[], nextCursor: string | null = null) => ({ items, nextCursor });

const shelf = (name: string, pages: ReturnType<typeof page> | ((cursor: string | null) => ReturnType<typeof page>)) =>
  http.get(`${API}/library`, ({ request }) => {
    const url = new URL(request.url);
    if (url.searchParams.get("shelf") !== name) return undefined; // left to the handler of that shelf
    return ok(typeof pages === "function" ? pages(url.searchParams.get("cursor")) : pages);
  });

let qc: QueryClient;
let updates: UrlUpdateEvent[];
function renderLibrary(search: string, handlers: RequestHandler[]) {
  server.use(...handlers);
  qc = makeQueryClient({ onBanned: vi.fn(), retryDelay: 0 });
  qc.setQueryData(qk.me, ada);
  updates = [];
  const Nuqs = withNuqsTestingAdapter({ searchParams: search, hasMemory: true, onUrlUpdate: (e) => updates.push(e) });
  return render(
    <QueryClientProvider client={qc}>
      <Nuqs>
        <LibraryView />
      </Nuqs>
    </QueryClientProvider>,
  );
}

const tile = (title: string) => screen.queryByText(title);

class ObserverStub {
  thresholds = [0];
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", ObserverStub);
  h.me = ada;
  h.playBook.mockReset();
  h.redirect.mockReset();
  h.replace.mockReset();
  h.pendingSlug = null;
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("guard", () => {
  const props = (search: Record<string, string>) => ({ searchParams: Promise.resolve(search) });

  it("guard keeps tab in returnTo", async () => {
    h.me = null;
    await expect(Page(props({ tab: "finished" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirect).toHaveBeenCalledWith("/sign-in?returnTo=%2Flibrary%3Ftab%3Dfinished");
  });

  it("signed out without a tab returns to /library", async () => {
    h.me = null;
    await expect(Page(props({}))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirect).toHaveBeenCalledWith("/sign-in?returnTo=%2Flibrary");
  });

  it("an unknown tab is not carried into returnTo", async () => {
    h.me = null;
    await expect(Page(props({ tab: "//evil.com" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirect).toHaveBeenCalledWith("/sign-in?returnTo=%2Flibrary");
  });

  it("a signed-in listener gets the library", async () => {
    server.use(shelf("saved", page([saved(1)])));
    const view = await Page(props({}));
    const Nuqs = withNuqsTestingAdapter({ searchParams: "" });
    render(
      <QueryClientProvider client={makeQueryClient({ onBanned: vi.fn() })}>
        <Nuqs>{view}</Nuqs>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Your library" })).toBeInTheDocument();
  });
});

describe("tabs", () => {
  it("the tab from the URL is selected", async () => {
    renderLibrary("?tab=finished", [shelf("finished", page([]))]);
    expect(screen.getByRole("tab", { name: "Finished" })).toHaveAttribute("aria-selected", "true");
    await screen.findByText("No finished books yet");
  });

  it("invalid tab falls back", async () => {
    renderLibrary("?tab=wishlist", [shelf("saved", page([saved(1)]))]);
    expect(screen.getByRole("tab", { name: "Saved" })).toHaveAttribute("aria-selected", "true");
    await screen.findByText("Moby-Dick");
  });

  it("tab change updates url", async () => {
    renderLibrary("", [shelf("saved", page([saved(1)])), shelf("in_progress", page([]))]);
    await screen.findByText("Moby-Dick");
    await userEvent.click(screen.getByRole("tab", { name: "In progress" }));
    await waitFor(() => expect(updates.at(-1)?.searchParams.get("tab")).toBe("in_progress"));
    expect(updates.at(-1)?.options.history).toBe("replace");
    expect(await screen.findByText("Nothing in progress")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Saved" }));
    expect(await screen.findByText("Moby-Dick")).toBeInTheDocument();
  });

  it("the arrow keys move between tabs", async () => {
    renderLibrary("", [shelf("saved", page([saved(1)])), shelf("in_progress", page([]))]);
    await screen.findByText("Moby-Dick");
    screen.getByRole("tab", { name: "Saved" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(screen.getByRole("tab", { name: "In progress" })).toHaveFocus());
  });

  it("fetches shelf", async () => {
    const urls: URL[] = [];
    renderLibrary("?tab=finished", [
      http.get(`${API}/library`, ({ request }) => {
        urls.push(new URL(request.url));
        return ok(page([]));
      }),
    ]);
    await screen.findByText("No finished books yet");
    expect(urls[0]?.searchParams.get("shelf")).toBe("finished");
    expect(urls[0]?.searchParams.get("limit")).toBe("24");
    expect(urls[0]?.searchParams.has("cursor")).toBe(false);
  });
});

describe("states", () => {
  it("empty copy for each tab", async () => {
    renderLibrary("", [shelf("saved", page([])), shelf("in_progress", page([])), shelf("finished", page([]))]);
    expect(await screen.findByText("Your library is empty")).toBeInTheDocument();
    expect(screen.getByText("Save books to find them here later.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse books" })).toHaveAttribute("href", "/browse");

    await userEvent.click(screen.getByRole("tab", { name: "In progress" }));
    expect(await screen.findByText("Nothing in progress")).toBeInTheDocument();
    expect(screen.getByText("Books you start will appear here.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse books" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "Finished" }));
    expect(await screen.findByText("No finished books yet")).toBeInTheDocument();
    expect(screen.getByText("Books you finish will appear here.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Browse books" })).not.toBeInTheDocument();
  });

  it("error: says so and Try again reloads", async () => {
    let calls = 0;
    renderLibrary("", [
      http.get(`${API}/library`, () => {
        calls += 1;
        return calls === 1 ? fail(400, "no") : ok(page([saved(1)]));
      }),
    ]);
    expect(await screen.findByText("We couldn't load your library.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Moby-Dick")).toBeInTheDocument();
  });

  it("loading: the tabs work while the grid waits", async () => {
    renderLibrary("", [http.get(`${API}/library`, () => delay("infinite"))]);
    expect(screen.getByRole("list", { name: "Loading your library" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("tab", { name: "Finished" })).toBeEnabled();
  });

  it("Load more fetches the next page with its cursor", async () => {
    const cursors: (string | null)[] = [];
    renderLibrary("", [
      shelf("saved", (cursor) => {
        cursors.push(cursor);
        return cursor ? page([saved(2)]) : page([saved(1)], "next");
      }),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Book 2")).toBeInTheDocument();
    expect(cursors).toEqual([null, "next"]);
    expect(screen.getByText("That's everything.")).toBeInTheDocument();
  });
});

describe("tiles", () => {
  it("in-progress resume", async () => {
    renderLibrary("?tab=in_progress", [
      shelf("in_progress", page([saved(1, { chapterId: "c2", positionSec: 300 })])),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Resume Moby-Dick" }));
    expect(h.playBook).toHaveBeenCalledWith({ slug: "book-1" }, { chapterId: "c2", positionSec: 300 }, { resume: true });
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
  });

  it("finished listens again from the start", async () => {
    renderLibrary("?tab=finished", [shelf("finished", page([saved(1, { chapterId: "c9", positionSec: 5 })]))]);
    await userEvent.click(await screen.findByRole("button", { name: "Listen again Moby-Dick" }));
    expect(h.playBook).toHaveBeenCalledWith({ slug: "book-1" });
  });

  it("saved plays the book", async () => {
    renderLibrary("", [shelf("saved", page([saved(1)]))]);
    await userEvent.click(await screen.findByRole("button", { name: "Play Moby-Dick" }));
    expect(h.playBook).toHaveBeenCalledWith({ slug: "book-1" });
  });

  it("unavailable finished item", async () => {
    renderLibrary("?tab=finished", [shelf("finished", page([saved(1, { available: false, book: book(1, { coverUrl: null }) })]))]);
    expect(await screen.findByText("No longer available")).toBeInTheDocument();
    expect(screen.getAllByText("Moby-Dick").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Listen again|Play|Resume/ })).not.toBeInTheDocument();
  });

  it("an unavailable saved item can still be removed", async () => {
    let items = [saved(1, { available: false })];
    let deleted = "";
    renderLibrary("", [
      http.get(`${API}/library`, () => ok(page(items))),
      http.delete(`${API}/library/:id`, ({ params }) => {
        deleted = String(params.id);
        items = [];
        return new Response(null, { status: 204 });
      }),
    ]);
    await screen.findByText("No longer available");
    expect(screen.queryByRole("link", { name: /Moby-Dick/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove Moby-Dick from library" }));
    await waitFor(() => expect(deleted).toBe("b1"));
    expect(await screen.findByText("Your library is empty")).toBeInTheDocument();
  });
});

describe("remove", () => {
  const removeButton = (title = "Moby-Dick") => screen.findByRole("button", { name: `Remove ${title} from library` });

  it("remove optimistic with toast", async () => {
    let items = [saved(1), saved(2)];
    renderLibrary("", [
      http.get(`${API}/library`, () => ok(page(items))),
      http.delete(`${API}/library/:id`, async () => {
        await delay(50);
        items = items.filter((i) => i.book.id !== "b1");
        return new Response(null, { status: 204 });
      }),
    ]);
    await userEvent.click(await removeButton());
    // At once, before the API has answered.
    expect(tile("Moby-Dick")).not.toBeInTheDocument();
    expect(screen.getByText("Book 2")).toBeInTheDocument();
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        "Removed from your library.",
        expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
      ),
    );
  });

  it("undo re-saves", async () => {
    let items = [saved(1), saved(2)];
    const puts: string[] = [];
    let shelfFetches = 0;
    renderLibrary("", [
      http.get(`${API}/library`, () => {
        shelfFetches += 1;
        return ok(page(items));
      }),
      http.get(`${API}/library/:id`, () => ok({ saved: true })),
      http.delete(`${API}/library/:id`, () => {
        items = items.filter((i) => i.book.id !== "b1");
        return new Response(null, { status: 204 });
      }),
      http.put(`${API}/library/:id`, ({ params }) => {
        puts.push(String(params.id));
        items = [saved(1), ...items];
        return ok({ saved: true });
      }),
    ]);
    await userEvent.click(await removeButton());
    await waitFor(() => expect(toast).toHaveBeenCalled());
    // The tile that started the removal is long gone by the time Undo is pressed.
    await waitFor(() => expect(tile("Moby-Dick")).not.toBeInTheDocument());
    const before = shelfFetches;
    const action = vi.mocked(toast).mock.calls[0]![1]!.action as unknown as { onClick: () => void };
    action.onClick();
    await waitFor(() => expect(puts).toEqual(["b1"]));
    expect(await screen.findByText("Moby-Dick")).toBeInTheDocument();
    expect(shelfFetches).toBeGreaterThan(before);
  });

  it("remove failure restores", async () => {
    // The DELETE waits for `release`, and the shelf is read once: after the failure only the rollback can bring
    // the tile back.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let reads = 0;
    renderLibrary("", [
      http.get(`${API}/library`, () => {
        reads += 1;
        return reads === 1 ? ok(page([saved(1), saved(2)])) : delay("infinite");
      }),
      http.delete(`${API}/library/:id`, async () => {
        await gate;
        return fail(500, "Could not remove the book");
      }),
    ]);
    await userEvent.click(await removeButton());
    expect(tile("Moby-Dick")).not.toBeInTheDocument();
    release();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not remove the book"));
    expect(await screen.findByText("Moby-Dick")).toBeInTheDocument();
    expect(screen.getByText("Book 2")).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalledWith("Removed from your library.", expect.anything());
  });

  it("removing last shows empty", async () => {
    let items = [saved(1)];
    renderLibrary("", [
      http.get(`${API}/library`, () => ok(page(items))),
      http.delete(`${API}/library/:id`, async () => {
        await delay(50);
        items = [];
        return new Response(null, { status: 204 });
      }),
    ]);
    await userEvent.click(await removeButton());
    expect(screen.getByText("Your library is empty")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Saved" })).not.toBeInTheDocument();
  });

  it("removing from a page that is not the last keeps every other book once", async () => {
    // Two pages of two books on an offset cursor, as the API serves them.
    let all = [1, 2, 3, 4, 5].map((n) => saved(n));
    renderLibrary("", [
      http.get(`${API}/library`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor");
        const offset = cursor ? Number(cursor) : 0;
        const next = offset + 2 < all.length ? String(offset + 2) : null;
        return ok(page(all.slice(offset, offset + 2), next));
      }),
      http.delete(`${API}/library/:id`, async ({ params }) => {
        await delay(40);
        all = all.filter((i) => i.book.id !== params.id);
        return new Response(null, { status: 204 });
      }),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByText("Book 4");
    // Book 1 sits on the first page; the second page was loaded before it went.
    await userEvent.click(await removeButton());
    // While the removal is in flight no further page is requested with an offset it is about to invalidate.
    expect(screen.getByRole("button", { name: "Load more" })).toBeDisabled();
    // Once it has settled the pages are read again, each cursor from the page before: 4 books, nothing left to load.
    await screen.findByText("That's everything.");
    const titles = () => within(screen.getByRole("list", { name: "Saved" })).getAllByRole("listitem").map((li) => li.textContent);
    await waitFor(() => expect(titles()).toHaveLength(4));
    // 2, 3, 4, 5 each exactly once; nothing missing, nothing doubled.
    for (const n of [2, 3, 4, 5]) expect(screen.getAllByText(`Book ${n}`)).toHaveLength(1);
    expect(tile("Moby-Dick")).not.toBeInTheDocument();
  });

  it("a book that shows up on two pages is shown once", async () => {
    renderLibrary("", [
      shelf("saved", (cursor) => (cursor ? page([saved(1), saved(2)]) : page([saved(1)], "next"))),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByText("Book 2");
    expect(screen.getAllByText("Moby-Dick")).toHaveLength(1);
  });
});

describe("library fixes", () => {
  const removeBtn = (title: string) => screen.findByRole("button", { name: `Remove ${title} from library` });

  /** Two removals in flight at once; each DELETE waits for its own gate, and the shelf is read once. */
  function twoRemovals(outcome: { b1: number; b2: number }) {
    const gates: Record<string, () => void> = {};
    const reads = { n: 0 };
    renderLibrary("", [
      http.get(`${API}/library`, () => {
        reads.n += 1;
        return reads.n === 1 ? ok(page([saved(1), saved(2), saved(3)])) : delay("infinite");
      }),
      http.delete(`${API}/library/:id`, async ({ params }) => {
        const id = String(params.id);
        await new Promise<void>((resolve) => (gates[id] = resolve));
        const status = id === "b1" ? outcome.b1 : outcome.b2;
        return status === 204 ? new Response(null, { status: 204 }) : fail(status, "Nope");
      }),
    ]);
    return gates;
  }

  it("one of two overlapping removals fails: only its book returns, at its place", async () => {
    const gates = twoRemovals({ b1: 204, b2: 500 });
    await userEvent.click(await removeBtn("Moby-Dick"));
    await userEvent.click(await removeBtn("Book 2"));
    expect(screen.queryByText("Moby-Dick")).not.toBeInTheDocument();
    await waitFor(() => expect(Object.keys(gates)).toHaveLength(2));
    gates.b2!();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    // Book 1 is still being removed: a whole-shelf snapshot would have brought it back here.
    expect(await screen.findByText("Book 2")).toBeInTheDocument();
    expect(screen.queryByText("Moby-Dick")).not.toBeInTheDocument();
    const titles = within(screen.getByRole("list", { name: "Saved" })).getAllByRole("listitem");
    expect(titles[0]).toHaveTextContent("Book 2");
    expect(titles[1]).toHaveTextContent("Book 3");
    gates.b1!();
  });

  it("both succeed: both stay gone", async () => {
    const gates = twoRemovals({ b1: 204, b2: 204 });
    await userEvent.click(await removeBtn("Moby-Dick"));
    await userEvent.click(await removeBtn("Book 2"));
    await waitFor(() => expect(Object.keys(gates)).toHaveLength(2));
    gates.b1!();
    gates.b2!();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Moby-Dick")).not.toBeInTheDocument();
    expect(screen.queryByText("Book 2")).not.toBeInTheDocument();
    expect(screen.getByText("Book 3")).toBeInTheDocument();
  });

  it("both fail: both return", async () => {
    const gates = twoRemovals({ b1: 500, b2: 500 });
    await userEvent.click(await removeBtn("Moby-Dick"));
    await userEvent.click(await removeBtn("Book 2"));
    await waitFor(() => expect(Object.keys(gates)).toHaveLength(2));
    gates.b1!();
    gates.b2!();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    const titles = within(screen.getByRole("list", { name: "Saved" })).getAllByRole("listitem");
    // Each exactly once (their order depends on which failed first).
    expect(titles).toHaveLength(3);
    for (const title of ["Moby-Dick", "Book 2", "Book 3"]) expect(screen.getAllByText(title)).toHaveLength(1);
  });

  it("an unavailable book gets no Undo", async () => {
    let items = [saved(1, { available: false })];
    renderLibrary("", [
      http.get(`${API}/library`, () => ok(page(items))),
      http.delete(`${API}/library/:id`, () => ((items = []), new Response(null, { status: 204 }))),
    ]);
    await userEvent.click(await removeBtn("Moby-Dick"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Removed from your library.", undefined));
  });

  it("Remove moves focus to the next tile, or the heading when it was the last", async () => {
    let items = [saved(1), saved(2)];
    renderLibrary("", [
      http.get(`${API}/library`, () => ok(page(items))),
      http.delete(`${API}/library/:id`, ({ params }) => {
        items = items.filter((i) => i.book.id !== params.id);
        return new Response(null, { status: 204 });
      }),
    ]);
    await userEvent.click(await removeBtn("Moby-Dick"));
    await waitFor(() => expect(screen.getByRole("link", { name: /Book 2/ })).toHaveFocus());
    await userEvent.click(await removeBtn("Book 2"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Your library" })).toHaveFocus());
  });

  it("a session that ended sends the listener to sign-in, back to this tab", async () => {
    renderLibrary("?tab=finished", [http.get(`${API}/library`, () => fail(401, "Unauthorized"))]);
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/sign-in?returnTo=%2Flibrary%3Ftab%3Dfinished"));
    expect(screen.queryByText("We couldn't load your library.")).not.toBeInTheDocument();
  });

  it("when me becomes signed-out the listener is sent to sign-in", async () => {
    renderLibrary("", [shelf("saved", page([saved(1)]))]);
    await screen.findByText("Moby-Dick");
    act(() => qc.setQueryData(qk.me, null));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/sign-in?returnTo=%2Flibrary"));
  });
});
