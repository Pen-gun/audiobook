import type { BookCard, Genre, Paginated } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { debounce, parseAsStringLiteral, useQueryState } from "nuqs";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGenres } from "@/features/genres/api/use-genres";
import { qk } from "@/lib/query-keys";
import { bookFixture } from "@/test/fixtures/book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useBookSearch } from "./api/use-book-search";
import { effectiveSort, toApiQuery, type BrowseParams } from "./browse-query";
import { BrowseView } from "./components/browse-view";
import { SearchField } from "./components/search-field";
import { useBrowseParams } from "./hooks/use-browse-params";

const h = vi.hoisted(() => ({ playBook: vi.fn(), pendingSlug: null as string | null }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: h.pendingSlug !== null, pendingSlug: h.pendingSlug }),
}));

const none: BrowseParams = { q: null, genre: null, language: null, length: null, sort: null };
const page = (n: number, nextCursor: string | null): Paginated<BookCard> => ({
  items: [{ ...bookFixture, id: `b${n}`, slug: `book-${n}`, title: `Book ${n}` }],
  nextCursor,
});

function setup(searchParams = "") {
  const updates: UrlUpdateEvent[] = [];
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Nuqs = withNuqsTestingAdapter({ searchParams, hasMemory: true, onUrlUpdate: (e) => updates.push(e) });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <Nuqs>{children}</Nuqs>
    </QueryClientProvider>
  );
  return { updates, queryClient, wrapper };
}

/** URL params and the search they drive, as the browse page uses them. */
function useBrowse() {
  const [params, setters] = useBrowseParams();
  return { params, setters, search: useBookSearch(params) };
}

const lastUrl = (updates: UrlUpdateEvent[]) => updates.at(-1)?.searchParams;

afterEach(() => vi.useRealTimers());

describe("toApiQuery", () => {
  it("drops nulls and adds the page size", () => {
    expect(toApiQuery({ ...none, q: "dune" })).toEqual({ q: "dune", limit: "24" });
  });

  it("passes every set param and the cursor", () => {
    expect(
      toApiQuery({ q: "dune", genre: "fiction", language: "en", length: "long", sort: "top_rated" }, "abc"),
    ).toEqual({ q: "dune", genre: "fiction", language: "en", length: "long", sort: "top_rated", cursor: "abc", limit: "24" });
  });

  it("does not send a relevance sort that contradicts the effective sort", () => {
    expect(toApiQuery({ ...none, sort: "relevance" })).toEqual({ limit: "24" });
    expect(toApiQuery({ ...none, q: "dune", sort: "relevance" })).toEqual({ q: "dune", sort: "relevance", limit: "24" });
  });
});

describe("effectiveSort", () => {
  it("is relevance with q, newest without, and an explicit value wins", () => {
    expect(effectiveSort({ ...none, q: "dune" })).toBe("relevance");
    expect(effectiveSort(none)).toBe("newest");
    expect(effectiveSort({ ...none, q: "dune", sort: "top_rated" })).toBe("top_rated");
    expect(effectiveSort({ ...none, sort: "newest", q: "dune" })).toBe("newest");
  });

  it("treats relevance without q as newest", () => {
    expect(effectiveSort({ ...none, sort: "relevance" })).toBe("newest");
  });
});

describe("useBrowseParams reading the URL", () => {
  it("ignores an invalid length, language and sort", () => {
    const { wrapper } = setup("?length=bogus&language=xx&sort=bogus&genre=fiction");
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    expect(result.current[0]).toEqual({ ...none, genre: "fiction" });
  });

  it("reads valid values", () => {
    const { wrapper } = setup("?q=dune&genre=fiction&language=de&length=short&sort=top_rated");
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    expect(result.current[0]).toEqual({ q: "dune", genre: "fiction", language: "de", length: "short", sort: "top_rated" });
  });

  it("trims q, caps it at 200 characters and treats an empty one as absent", () => {
    const long = "a".repeat(250);
    const a = renderHook(() => useBrowseParams(), { wrapper: setup(`?q=%20%20dune%20`).wrapper });
    expect(a.result.current[0].q).toBe("dune");
    const b = renderHook(() => useBrowseParams(), { wrapper: setup(`?q=${long}`).wrapper });
    expect(b.result.current[0].q).toBe("a".repeat(200));
    const c = renderHook(() => useBrowseParams(), { wrapper: setup("?q=%20%20").wrapper });
    expect(c.result.current[0].q).toBeNull();
    const d = renderHook(() => useBrowseParams(), { wrapper: setup("?q=").wrapper });
    expect(d.result.current[0].q).toBeNull();
  });
});

describe("useBrowseParams setters", () => {
  it("normalises q when setting: trimmed, capped, empty removes it", async () => {
    const { wrapper, updates } = setup("?q=old");
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    await act(() => result.current[1].setQ("  dune  "));
    expect(lastUrl(updates)?.get("q")).toBe("dune");
    await act(() => result.current[1].setQ("b".repeat(300)));
    expect(lastUrl(updates)?.get("q")).toBe("b".repeat(200));
    await act(() => result.current[1].setQ("   "));
    expect(lastUrl(updates)?.has("q")).toBe(false);
    expect(result.current[0].q).toBeNull();
  });

  it("pushes history for filters and replaces it for typing, and a caller can override both", async () => {
    const { wrapper, updates } = setup();
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    await act(() => result.current[1].setGenre("fiction"));
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setLanguage("en"));
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setLength("short"));
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setSort("top_rated"));
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setQ("dune"));
    expect(updates.at(-1)?.options.history).toBe("replace");
    await act(() => result.current[1].setQ("dunes", { history: "push" }));
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setGenre("history", { history: "replace" }));
    expect(updates.at(-1)?.options.history).toBe("replace");
  });

  it("clears q, every filter and the sort in one update", async () => {
    const { wrapper, updates } = setup("?q=dune&genre=fiction&language=en&length=long&sort=top_rated&focus=search");
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    const before = updates.length;
    await act(() => result.current[1].clearAll());
    expect(updates).toHaveLength(before + 1);
    expect(result.current[0]).toEqual(none);
    expect(updates.at(-1)?.options.history).toBe("push");
    expect([...(lastUrl(updates)?.keys() ?? [])]).toEqual(["focus"]);
  });

  it("applies a nuqs debounce to the URL only: the state is immediate, the URL follows after the delay", async () => {
    vi.useFakeTimers();
    const { wrapper, updates } = setup();
    const { result } = renderHook(() => useBrowseParams(), { wrapper });
    act(() => {
      result.current[1].setQ("dune", { limitUrlUpdates: debounce(300) });
    });
    expect(result.current[0].q).toBe("dune");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(updates).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(2));
    expect(lastUrl(updates)?.get("q")).toBe("dune");
  });
});

describe("useBookSearch", () => {
  it("sends special characters in q exactly as typed", async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get(`${API}/books`, ({ request }) => {
        seen.push(new URL(request.url).searchParams.get("q"));
        return ok(page(1, null));
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useBrowse(), { wrapper });
    const typed = 'a & b "c++"';
    await act(() => result.current.setters.setQ(typed));
    await waitFor(() => expect(seen).toContain(typed));
    await waitFor(() => expect(result.current.search.data?.pages[0]?.items).toHaveLength(1));
  });

  it("asks for the next page with the cursor of the last one", async () => {
    const cursors: (string | null)[] = [];
    server.use(
      http.get(`${API}/books`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor");
        cursors.push(cursor);
        return ok(cursor === "abc" ? page(2, null) : page(1, "abc"));
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(result.current.search.hasNextPage).toBe(true));
    await act(() => result.current.search.fetchNextPage());
    await waitFor(() => expect(result.current.search.data?.pages).toHaveLength(2));
    expect(cursors).toEqual([null, "abc"]);
    expect(result.current.search.hasNextPage).toBe(false);
  });

  it("starts again from the first page when q or a filter changes", async () => {
    const cursors: (string | null)[] = [];
    server.use(
      http.get(`${API}/books`, ({ request }) => {
        const url = new URL(request.url);
        cursors.push(url.searchParams.get("cursor"));
        return ok(page(1, "abc"));
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(result.current.search.hasNextPage).toBe(true));
    await act(() => result.current.search.fetchNextPage());
    await waitFor(() => expect(cursors).toEqual([null, "abc"]));
    await act(() => result.current.setters.setGenre("fiction"));
    await waitFor(() => expect(cursors).toHaveLength(3));
    expect(cursors[2]).toBeNull();
    await act(() => result.current.setters.setQ("dune"));
    await waitFor(() => expect(cursors).toHaveLength(4));
    expect(cursors[3]).toBeNull();
  });

  it("never sends sort=relevance without q, and sends the filters it has", async () => {
    const queries: string[] = [];
    server.use(
      http.get(`${API}/books`, ({ request }) => {
        queries.push(new URL(request.url).search);
        return ok(page(1, null));
      }),
    );
    const { wrapper } = setup("?sort=relevance&genre=fiction");
    renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(queries).toHaveLength(1));
    expect(new URLSearchParams(queries[0]).get("sort")).toBeNull();
    expect(new URLSearchParams(queries[0]).get("genre")).toBe("fiction");
    expect(new URLSearchParams(queries[0]).get("limit")).toBe("24");
  });

  it("cancels an outdated request when the search changes", async () => {
    const aborted: string[] = [];
    server.use(
      http.get(`${API}/books`, async ({ request }) => {
        const q = new URL(request.url).searchParams.get("q") ?? "";
        if (q !== "second") {
          await new Promise<void>((resolve) =>
            request.signal.addEventListener("abort", () => {
              aborted.push(q);
              resolve();
            }),
          );
          return HttpResponse.error();
        }
        return ok(page(2, null));
      }),
    );
    const { wrapper } = setup("?q=first");
    const { result } = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(result.current.search.isFetching).toBe(true));
    await act(() => result.current.setters.setQ("second"));
    await waitFor(() => expect(aborted).toEqual(["first"]));
    await waitFor(() => expect(result.current.search.data?.pages[0]?.items[0]?.slug).toBe("book-2"));
  });

  it("keys equal searches alike whatever the order or null-ness of params, apart from a plain list query", async () => {
    server.use(http.get(`${API}/books`, () => ok(page(1, null))));
    expect(qk.books.list({ q: "x", genre: null })).toEqual(qk.books.list({ genre: undefined, q: "x" }));
    expect(qk.books.list({ a: 1, b: 2 })).toEqual(qk.books.list({ b: 2, a: 1 }));
    expect(qk.books.list({ q: "x" })).not.toEqual(qk.books.list({ q: "y" }));

    const { wrapper, queryClient } = setup("?q=x");
    const { result } = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(result.current.search.isSuccess).toBe(true));
    const keys = queryClient.getQueryCache().getAll().map((q) => q.queryKey);
    expect(keys).toHaveLength(1);
    const listKey = qk.books.list({ ...toApiQuery(result.current.params), sort: effectiveSort(result.current.params) });
    expect(keys[0]).not.toEqual(listKey);
    expect(keys[0]?.slice(0, 3)).toEqual(listKey);
  });

  it("shares one cache entry between an omitted sort and the same explicit default, and leaves the URL alone", async () => {
    server.use(http.get(`${API}/books`, () => ok(page(1, null))));
    const { wrapper, queryClient, updates } = setup("?q=x");
    const first = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(first.result.current.search.isSuccess).toBe(true));
    await act(() => first.result.current.setters.setSort("relevance"));
    await waitFor(() => expect(first.result.current.params.sort).toBe("relevance"));
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1);
    expect(lastUrl(updates)?.get("sort")).toBe("relevance");
    // Relevance without a query is newest: it shares the entry of a bare browse.
    await act(() => first.result.current.setters.setQ(null));
    await waitFor(() => expect(first.result.current.search.isSuccess).toBe(true));
    await act(() => first.result.current.setters.setSort(null));
    await waitFor(() => expect(first.result.current.params.sort).toBeNull());
    expect(queryClient.getQueryCache().getAll()).toHaveLength(2);
  });

  it("surfaces a failed first page as an error", async () => {
    server.use(http.get(`${API}/books`, () => fail(500, "boom")));
    const { wrapper } = setup();
    const { result } = renderHook(() => useBrowse(), { wrapper });
    await waitFor(() => expect(result.current.search.isError).toBe(true));
  });
});

describe("useGenres", () => {
  it("returns the genre list the API sends", async () => {
    const genres: Genre[] = [{ id: "g1", name: "Fiction", slug: "fiction", bookCount: 12 }];
    server.use(http.get(`${API}/genres`, () => ok({ genres })));
    const { wrapper } = setup();
    const { result } = renderHook(() => useGenres(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(genres));
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------------------------------------------

/** jsdom has no IntersectionObserver: this one lets a test say when the sentinel comes into view. */
const observers: { callback: IntersectionObserverCallback; target?: Element }[] = [];
class ObserverStub {
  thresholds = [0];
  constructor(callback: IntersectionObserverCallback) {
    observers.push({ callback });
  }
  observe(target: Element) {
    observers[observers.length - 1]!.target = target;
  }
  unobserve() {}
  disconnect() {}
}
function sentinelInView(isIntersecting = true) {
  act(() => {
    for (const { callback, target } of observers)
      if (target?.isConnected)
        callback(
          [{ isIntersecting, intersectionRatio: isIntersecting ? 1 : 0, target } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
  });
}

beforeEach(() => {
  observers.length = 0;
  vi.stubGlobal("IntersectionObserver", ObserverStub);
  // Radix Select and Popover use these; jsdom lacks them.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  h.playBook.mockReset();
  h.pendingSlug = null;
});
afterEach(() => vi.unstubAllGlobals());

const genres: Genre[] = [
  { id: "g1", name: "Fiction", slug: "fiction", bookCount: 12 },
  { id: "g2", name: "History", slug: "history", bookCount: 4 },
];
const books = (n: number, from = 1): BookCard[] =>
  Array.from({ length: n }, (_, i) => ({ ...bookFixture, id: `b${from + i}`, slug: `book-${from + i}`, title: `Book ${from + i}` }));
const listOf = (items: BookCard[], nextCursor: string | null = null): Paginated<BookCard> => ({ items, nextCursor });

type Handler = (url: URL) => Response | Promise<Response>;
function serve(onBooks: Handler, onGenres: Handler = () => ok({ genres })) {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/books`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return onBooks(url);
    }),
    http.get(`${API}/genres`, ({ request }) => onGenres(new URL(request.url))),
  );
  return requests;
}

function renderBrowse(searchParams = "") {
  const ctx = setup(searchParams);
  render(<BrowseView />, { wrapper: ctx.wrapper });
  return { ...ctx, user: userEvent.setup() };
}

const search = () => screen.getByRole("searchbox", { name: "Search books" });
const grid = () => screen.getByRole("list", { name: "Search results" });
const tileTitles = () => within(grid()).getAllByRole("link").map((a) => a.textContent);

async function chooseGenre(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("button", { name: /^Genre/ }));
  await user.click(await screen.findByRole("radio", { name: new RegExp(name) }));
}

describe("BrowseView", () => {
  it("writes q to the URL 300 ms after the last keystroke", async () => {
    vi.useFakeTimers();
    serve(() => ok(listOf([])));
    const { updates } = renderBrowse();
    fireEvent.change(search(), { target: { value: "dune" } });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(updates).toHaveLength(0);
    // nuqs adds up to 50 ms of its own spacing to the write.
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(lastUrl(updates)?.get("q")).toBe("dune");
    expect(updates.at(-1)?.options.history).toBe("replace");
  });

  it("drops a waiting write when a link or a table row is pressed, not for a new tab or a button", async () => {
    vi.useFakeTimers();
    const setQ = vi.fn();
    const { wrapper } = setup();
    render(
      <>
        <SearchField q={null} setQ={setQ} />
        <a href="#x">Link</a>
        <a href="#x" target="_blank" rel="noopener">
          New tab
        </a>
        <button type="button">Button</button>
        <table>
          <tbody>
            <tr>
              <td>Row</td>
            </tr>
          </tbody>
        </table>
      </>,
      { wrapper },
    );
    const box = screen.getByRole("searchbox");
    const typeThenPress = (text: string, init?: MouseEventInit) => {
      setQ.mockClear();
      fireEvent.change(box, { target: { value: `${box.getAttribute("value")}x` } });
      fireEvent.click(screen.getByText(text), init);
      act(() => void vi.advanceTimersByTime(300));
      return setQ.mock.calls.length;
    };
    expect(typeThenPress("Link")).toBe(0);
    expect(typeThenPress("Row")).toBe(0);
    expect(typeThenPress("New tab")).toBe(1);
    expect(typeThenPress("Link", { ctrlKey: true })).toBe(1);
    expect(typeThenPress("Button")).toBe(1);
  });

  it("commits at once on Enter and on clear, and drops the pending write", async () => {
    vi.useFakeTimers();
    serve(() => ok(listOf([])));
    const { updates } = renderBrowse();
    fireEvent.change(search(), { target: { value: "dune" } });
    fireEvent.submit(search());
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(lastUrl(updates)?.get("q")).toBe("dune");
    const writes = updates.length;
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(updates).toHaveLength(writes);
    fireEvent.change(search(), { target: { value: "dunes" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(lastUrl(updates)?.has("q")).toBe(false);
    expect(search()).toHaveValue("");
  });

  it("drops a pending write on Enter even when the setter has changed identity since", async () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const { wrapper } = setup();
    const { rerender } = render(<SearchField q={null} setQ={first} />, { wrapper });
    fireEvent.change(search(), { target: { value: "dune" } });
    rerender(<SearchField q={null} setQ={second} />);
    fireEvent.submit(search());
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith("dune");
  });

  it("follows q when it changes from outside, and keeps what the user typed after its own write", async () => {
    vi.useFakeTimers();
    serve(() => ok(listOf([])));
    const { updates } = renderBrowse("?q=dune&genre=fiction");
    expect(search()).toHaveValue("dune");
    fireEvent.change(search(), { target: { value: "dunes" } });
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(lastUrl(updates)?.get("q")).toBe("dunes");
    // The user types on while the write comes back: the field keeps their text.
    fireEvent.change(search(), { target: { value: "dunes mes" } });
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(lastUrl(updates)?.get("q")).toBe("dunes mes");
    expect(search()).toHaveValue("dunes mes");
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(search()).toHaveValue("");
  });

  it("chips a chosen genre, removes it, and Clear all empties the URL", async () => {
    serve(() => ok(listOf(books(2))));
    const { user, updates } = renderBrowse("?q=dune&language=de");
    await chooseGenre(user, "Fiction");
    expect(lastUrl(updates)?.get("genre")).toBe("fiction");
    expect(updates.at(-1)?.options.history).toBe("push");
    const active = screen.getByRole("group", { name: "Active filters" });
    expect(within(active).getByText("Fiction")).toBeInTheDocument();
    expect(within(active).getByText("German")).toBeInTheDocument();
    expect(screen.getByText('Results for "dune"')).toBeInTheDocument();
    await user.click(within(active).getByRole("button", { name: "Remove filter German" }));
    expect(lastUrl(updates)?.has("language")).toBe(false);
    await user.click(within(active).getByRole("button", { name: "Clear all" }));
    expect([...(lastUrl(updates)?.keys() ?? [])]).toEqual([]);
    expect(screen.queryByRole("group", { name: "Active filters" })).not.toBeInTheDocument();
  });

  it("offers relevance only with a query", async () => {
    serve(() => ok(listOf(books(2))));
    const { user } = renderBrowse();
    const sort = screen.getByRole("combobox", { name: "Sort" });
    expect(sort).toHaveTextContent("Newest");
    await user.click(sort);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Newest", "Top rated"]);
  });

  it("offers relevance, and defaults to it, when there is a query", async () => {
    serve(() => ok(listOf(books(2))));
    const { user } = renderBrowse("?q=dune");
    const sort = screen.getByRole("combobox", { name: "Sort" });
    expect(sort).toHaveTextContent("Relevance");
    await user.click(sort);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Relevance", "Newest", "Top rated"]);
  });

  it("shows the latest query's books even when an earlier one answers later", async () => {
    serve(async (url) => {
      if (url.searchParams.get("q") === "du") {
        await new Promise((r) => setTimeout(r, 200));
        return ok(listOf([{ ...bookFixture, id: "du", slug: "du", title: "Duel" }]));
      }
      return ok(listOf([{ ...bookFixture, id: "dune", slug: "dune", title: "Dune" }]));
    });
    const { user } = renderBrowse();
    await user.type(search(), "du{Enter}");
    await user.type(search(), "ne{Enter}");
    await waitFor(() => expect(tileTitles().join()).toContain("Dune"));
    await new Promise((r) => setTimeout(r, 300));
    expect(tileTitles().join()).not.toContain("Duel");
  });

  it("keeps the previous results, dimmed and busy, while a new filter loads", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    serve(async (url) => {
      if (url.searchParams.has("genre")) await gate;
      return ok(listOf(books(3)));
    });
    const { user } = renderBrowse();
    await screen.findByText("Book 1");
    expect(grid()).not.toHaveAttribute("aria-busy", "true");
    await chooseGenre(user, "Fiction");
    await waitFor(() => expect(grid()).toHaveAttribute("aria-busy", "true"));
    expect(tileTitles()).toHaveLength(3);
    expect(grid()).toHaveClass("opacity-50");
    release();
    await waitFor(() => expect(grid()).not.toHaveAttribute("aria-busy", "true"));
  });

  it("asks for a page once when the sentinel and the button fire together", async () => {
    const requests = serve(async (url) => {
      if (url.searchParams.get("cursor") === "abc") {
        await new Promise((r) => setTimeout(r, 50));
        return ok(listOf(books(2, 25)));
      }
      return ok(listOf(books(24), "abc"));
    });
    renderBrowse();
    const button = await screen.findByRole("button", { name: "Load more" });
    await act(async () => {
      sentinelInView();
      button.click();
    });
    await screen.findByText("Book 25");
    expect(requests.filter((u) => u.searchParams.get("cursor") === "abc")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    expect(screen.getByText("That's everything.")).toBeInTheDocument();
  });

  it("loads the next page when the sentinel comes into view", async () => {
    serve((url) => ok(url.searchParams.get("cursor") ? listOf(books(1, 25)) : listOf(books(24), "abc")));
    renderBrowse();
    await screen.findByText("Book 24");
    sentinelInView();
    await screen.findByText("Book 25");
  });

  it("shows a book that moved between pages once", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    serve((url) => ok(url.searchParams.get("cursor") ? listOf([...books(1, 24), ...books(1, 25)]) : listOf(books(24), "abc")));
    const { user } = renderBrowse();
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByText("Book 25");
    expect(screen.getAllByText("Book 24")).toHaveLength(1);
    expect(tileTitles()).toHaveLength(25);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("names an unknown genre in its chip and says nothing matches", async () => {
    serve(() => ok(listOf([])));
    renderBrowse("?genre=gone");
    expect(await screen.findByText("No books match")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Active filters" })).getByText("gone")).toBeInTheDocument();
    expect(screen.getByText("Try a different search or remove a filter.")).toBeInTheDocument();
  });

  it("clears the filters from the empty state", async () => {
    serve(() => ok(listOf([])));
    const { user, updates } = renderBrowse("?genre=gone&sort=top_rated");
    await user.click(await screen.findByRole("button", { name: "Clear filters" }));
    expect([...(lastUrl(updates)?.keys() ?? [])]).toEqual([]);
  });

  it("says the catalogue is empty when there is nothing to filter", async () => {
    serve(() => ok(listOf([])));
    renderBrowse();
    expect(await screen.findByText("No books yet")).toBeInTheDocument();
    expect(screen.getByText("Books will appear here as soon as they're published.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("offers a retry when the first page fails", async () => {
    let fails = true;
    serve(() => (fails ? fail(500, "boom") : ok(listOf(books(2)))));
    const { user } = renderBrowse();
    expect(await screen.findByText("We couldn't load results.")).toBeInTheDocument();
    fails = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Book 2");
  });

  it("keeps the loaded books and offers a retry when the next page fails, without retrying by itself", async () => {
    let fails = true;
    const requests = serve((url) =>
      url.searchParams.get("cursor")
        ? fails
          ? fail(500, "boom")
          : ok(listOf(books(1, 25)))
        : ok(listOf(books(24), "abc")),
    );
    const { user } = renderBrowse();
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("We couldn't load more books.")).toBeInTheDocument();
    expect(tileTitles()).toHaveLength(24);
    // The sentinel is still in view: the failure must not start a loop.
    sentinelInView();
    await new Promise((r) => setTimeout(r, 100));
    expect(requests.filter((u) => u.searchParams.get("cursor"))).toHaveLength(1);
    fails = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Book 25");
    expect(screen.queryByText("We couldn't load more books.")).not.toBeInTheDocument();
  });

  it("announces the number of books once loading has finished", async () => {
    serve((url) => ok(url.searchParams.get("cursor") ? listOf(books(1, 25)) : listOf(books(24), "abc")));
    const { user } = renderBrowse();
    const live = await screen.findByRole("status");
    await waitFor(() => expect(live).toHaveTextContent("24 books shown"));
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(live).toHaveTextContent("25 books shown"));
  });

  it("does not announce again when a background refetch brings the same books", async () => {
    let release = Promise.resolve();
    serve(async () => {
      await release;
      return ok(listOf(books(3)));
    });
    const { queryClient } = renderBrowse();
    const live = await screen.findByRole("status");
    await waitFor(() => expect(live).toHaveTextContent("3 books shown"));
    let open!: () => void;
    release = new Promise<void>((r) => (open = r));
    let refetch!: Promise<unknown>;
    act(() => {
      refetch = queryClient.invalidateQueries();
    });
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    expect(live).toHaveTextContent("3 books shown");
    open();
    await act(() => refetch);
    expect(live).toHaveTextContent("3 books shown");
  });

  it("marks the results busy during the first load", async () => {
    serve(() => ok(listOf(books(3))));
    renderBrowse();
    expect(grid()).toHaveAttribute("aria-busy", "true");
    await screen.findByText("Book 1");
    expect(grid()).not.toHaveAttribute("aria-busy", "true");
  });

  it("plays a book from its tile and shows loading only on the pressed one", async () => {
    serve(() => ok(listOf(books(2))));
    h.pendingSlug = "book-2";
    const { user } = renderBrowse();
    await screen.findByText("Book 1");
    expect(screen.getByRole("button", { name: "Play Book 2" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Play Book 1" })).not.toHaveAttribute("aria-busy");
    await user.click(screen.getByRole("button", { name: "Play Book 1" }));
    expect(h.playBook).toHaveBeenCalledWith({ slug: "book-1" });
  });

  it("names each filter popover after its filter", async () => {
    serve(() => ok(listOf(books(2))));
    const { user } = renderBrowse();
    await user.click(screen.getByRole("button", { name: /^Length/ }));
    expect(await screen.findByRole("dialog", { name: "Length" })).toBeInTheDocument();
  });

  it("shows a retry inside the genre popover when genres fail, and the page keeps working", async () => {
    let fails = true;
    serve(() => ok(listOf(books(2))), () => (fails ? fail(500, "boom") : ok({ genres })));
    const { user } = renderBrowse();
    await user.click(screen.getByRole("button", { name: /^Genre/ }));
    expect(await screen.findByText("Couldn't load genres")).toBeInTheDocument();
    expect(await screen.findByText("Book 1")).toBeInTheDocument();
    fails = false;
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("radio", { name: /Fiction/ })).toBeInTheDocument();
  });

  it("filters from the phone sheet with the same options, and Show results closes it", async () => {
    serve(() => ok(listOf(books(2))));
    const { user, updates } = renderBrowse();
    await user.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = await screen.findByRole("dialog", { name: "Filters" });
    expect(within(sheet).getByRole("radio", { name: "Any language" })).toBeChecked();
    await user.click(await within(sheet).findByRole("radio", { name: /Fiction/ }));
    await user.click(within(sheet).getByRole("radio", { name: "Over 10 hours" }));
    expect(lastUrl(updates)?.get("genre")).toBe("fiction");
    expect(lastUrl(updates)?.get("length")).toBe("long");
    await user.click(within(sheet).getByRole("button", { name: "Show results" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeInTheDocument();
  });

  it("focuses the search field for ?focus=search and removes the param without a history entry", async () => {
    serve(() => ok(listOf(books(1))));
    const { updates } = renderBrowse("?focus=search&genre=fiction");
    await waitFor(() => expect(search()).toHaveFocus());
    await waitFor(() => expect(lastUrl(updates)?.has("focus")).toBe(false));
    expect(lastUrl(updates)?.get("genre")).toBe("fiction");
    expect(updates.at(-1)?.options.history).toBe("replace");
  });

  it("focuses the field again when the search link is pressed while already on the page", async () => {
    serve(() => ok(listOf(books(1))));
    function SearchLink() {
      const [, setFocus] = useQueryState("focus", parseAsStringLiteral(["search"]));
      return <button onClick={() => void setFocus("search")}>Search link</button>;
    }
    const ctx = setup();
    const user = userEvent.setup();
    render(
      <>
        <SearchLink />
        <BrowseView />
      </>,
      { wrapper: ctx.wrapper },
    );
    expect(search()).not.toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Search link" }));
    await waitFor(() => expect(search()).toHaveFocus());
    search().blur();
    await user.click(screen.getByRole("button", { name: "Search link" }));
    await waitFor(() => expect(search()).toHaveFocus());
  });
});
