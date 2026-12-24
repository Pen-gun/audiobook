import type { BookCard, Genre, Paginated } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { debounce } from "nuqs";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useGenres } from "@/features/genres/api/use-genres";
import { qk } from "@/lib/query-keys";
import { bookFixture } from "@/test/fixtures/book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useBookSearch } from "./api/use-book-search";
import { effectiveSort, toApiQuery, type BrowseParams } from "./browse-query";
import { useBrowseParams } from "./hooks/use-browse-params";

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
