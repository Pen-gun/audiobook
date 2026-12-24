import type { AdminBookListItem, Paginated } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { adminBookRowFixture as item } from "@/test/fixtures/admin-book";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useAdminBooks } from "./api/use-admin-books";
import { useAdminBooksParams } from "./hooks/use-admin-books-params";

const page = (items: AdminBookListItem[], nextCursor: string | null = null): Paginated<AdminBookListItem> => ({
  items,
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

/** Answers GET /admin/books and records each query string. */
function serveBooks(reply: (params: URLSearchParams) => Paginated<AdminBookListItem> = () => page([item])) {
  const seen: URLSearchParams[] = [];
  server.use(
    http.get(`${API}/admin/books`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      seen.push(params);
      return ok(reply(params));
    }),
  );
  return seen;
}

function useList() {
  const [params, setters] = useAdminBooksParams();
  return { params, setters, list: useAdminBooks(params) };
}

describe("admin books data", () => {
  it("sends q and status", async () => {
    const seen = serveBooks();
    const { wrapper } = setup("?q=sig&status=DRAFT");
    const { result } = renderHook(useList, { wrapper });
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    expect(Object.fromEntries(seen[0]!)).toEqual({ q: "sig", status: "DRAFT", limit: "24" });
    expect(seen[0]!.has("ownerId")).toBe(false);
  });

  it("invalid status ignored", async () => {
    const seen = serveBooks();
    const { wrapper } = setup("?status=deleted");
    const { result } = renderHook(useList, { wrapper });
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    expect(result.current.params.status).toBeNull();
    expect(Object.fromEntries(seen[0]!)).toEqual({ limit: "24" });
  });

  it("load more uses cursor", async () => {
    const seen = serveBooks((p) => (p.get("cursor") ? page([{ ...item, id: "b2" }]) : page([item], "next1")));
    const { wrapper } = setup();
    const { result } = renderHook(useList, { wrapper });
    await waitFor(() => expect(result.current.list.hasNextPage).toBe(true));
    await act(async () => void (await result.current.list.fetchNextPage()));
    expect(seen[1]!.get("cursor")).toBe("next1");
    await waitFor(() => expect(result.current.list.data?.pages).toHaveLength(2));
    expect(result.current.list.hasNextPage).toBe(false);
  });

  it("the status filter pushes history, typing replaces it, and clearing removes both", async () => {
    const { wrapper, updates } = setup("?q=old");
    const { result } = renderHook(useAdminBooksParams, { wrapper });
    await act(() => result.current[1].setStatus("PENDING"));
    expect(updates.at(-1)?.searchParams.get("status")).toBe("PENDING");
    expect(updates.at(-1)?.options.history).toBe("push");
    await act(() => result.current[1].setQ("  new "));
    expect(updates.at(-1)?.searchParams.get("q")).toBe("new");
    expect(updates.at(-1)?.options.history).toBe("replace");
    await act(() => result.current[1].clear());
    expect(updates.at(-1)?.searchParams.toString()).toBe("");
  });
});
