import type { AdminBookListItem, Paginated, PermissionKey } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { withNuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { adminBookRowFixture as item } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { useAdminBooks } from "./api/use-admin-books";
import { AdminBooksView } from "./components/admin-books-view";
import { useAdminBooksParams } from "./hooks/use-admin-books-params";

const h = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));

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

describe("AdminBooksView", () => {
  const desktopMatchMedia = (desktop: boolean) =>
    ((query: string) => ({
      matches: desktop && query === "(min-width: 768px)",
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

  function renderView({
    searchParams = "",
    desktop = true,
    permissions = { isSuperAdmin: true, permissions: [] as PermissionKey[] },
  } = {}) {
    window.matchMedia = desktopMatchMedia(desktop);
    server.use(
      http.get(`${API}/me`, () => ok({ user: { id: "u1", name: "Ada" }, roles: [] })),
      http.get(`${API}/me/permissions`, () => ok(permissions)),
    );
    const s = setup(searchParams);
    render(<AdminBooksView permissions={permissions} />, { wrapper: s.wrapper });
    return { ...s, user: userEvent.setup() };
  }
  const second = { ...item, id: "b2", slug: "harbor", title: "Harbor Lights", source: "UPLOAD", status: "DRAFT" } as const;

  beforeEach(() => h.push.mockReset());
  afterEach(() => vi.useRealTimers());

  it("renders columns", async () => {
    serveBooks();
    renderView();
    await screen.findByRole("link", { name: "The Silent Signal" });
    const table = screen.getByRole("table", { name: "Books" });
    const row = within(table).getByRole("row", { name: /The Silent Signal/ });
    expect(within(table).getAllByRole("columnheader").map((c) => c.textContent)).toEqual([
      "Cover", "Title", "Status", "Chapters", "Length", "Updated", "Actions",
    ]);
    expect(within(row).getByText("Ada Author · LibriVox")).toBeInTheDocument();
    expect(within(row).getByText("Published")).toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "3" })).toBeInTheDocument();
    expect(within(row).getByText("1 h 12 min")).toBeInTheDocument();
    expect(within(row).getByText("12 Dec 2026")).toBeInTheDocument();
  });

  it("no LibriVox suffix on an uploaded book", async () => {
    serveBooks(() => page([second]));
    renderView();
    expect(await screen.findByText("Ada Author")).toBeInTheDocument();
  });

  it("view on site only for published", async () => {
    serveBooks(() => page([item, second]));
    const { user } = renderView();
    await user.click(await screen.findByRole("button", { name: "Actions for The Silent Signal" }));
    const site = screen.getByRole("menuitem", { name: "View on site" });
    expect(site).toHaveAttribute("href", "/books/the-silent-signal");
    expect(site).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveAttribute("href", "/admin/books/b1");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Actions for Harbor Lights" }));
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "View on site" })).toBeNull();
  });

  it("menu click does not navigate", async () => {
    serveBooks();
    const { user } = renderView();
    await user.click(await screen.findByRole("button", { name: "Actions for The Silent Signal" }));
    // Portal content still bubbles through React's tree to the row.
    fireEvent.click(screen.getByRole("menu"));
    expect(h.push).not.toHaveBeenCalled();
  });

  it("row click navigates", async () => {
    serveBooks();
    const { user } = renderView();
    await screen.findByRole("link", { name: "The Silent Signal" });
    await user.click(within(screen.getByRole("table", { name: "Books" })).getByText("Published"));
    expect(h.push).toHaveBeenCalledExactlyOnceWith("/admin/books/b1");
  });

  it("truncates long titles", async () => {
    const title = "A very long title ".repeat(11).trim();
    serveBooks(() => page([{ ...item, title }]));
    renderView();
    const link = await screen.findByRole("link", { name: title });
    expect(link).toHaveClass("truncate");
    expect(link).toHaveAttribute("title", title);
    expect(link.closest("td")).toHaveClass("max-w-0");
  });

  it("tab order", async () => {
    serveBooks(() => page([item, second]));
    const { user } = renderView();
    (await screen.findByRole("link", { name: "The Silent Signal" })).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Actions for The Silent Signal" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Harbor Lights" })).toHaveFocus();
  });

  it("header actions gated", async () => {
    serveBooks();
    renderView({ permissions: { isSuperAdmin: false, permissions: ["book:create", "book:update:own"] } });
    expect(await screen.findByRole("link", { name: "New book" })).toHaveAttribute("href", "/admin/books/new");
    expect(screen.queryByRole("link", { name: "Import from LibriVox" })).toBeNull();
  });

  it("someone who can only create books is told so, and no list is requested", async () => {
    const seen = serveBooks();
    const { queryClient } = renderView({ permissions: { isSuperAdmin: false, permissions: ["book:create"] } });
    expect(await screen.findByRole("link", { name: "New book" })).toHaveAttribute("href", "/admin/books/new");
    expect(screen.getByText("You can create books, but not open them")).toBeInTheDocument();
    expect(screen.getByText("An editor will continue with each book you create.")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Status" })).toBeNull();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(seen).toEqual([]);
  });

  it.each(["book:update:own", "book:update:any", "book:publish"] as const)("%s opens the list", async (key) => {
    serveBooks();
    renderView({ permissions: { isSuperAdmin: false, permissions: [key] } });
    expect(await screen.findByRole("link", { name: "The Silent Signal" })).toBeInTheDocument();
  });

  it("a moderator gets neither header action", async () => {
    serveBooks();
    const { queryClient } = renderView({ permissions: { isSuperAdmin: false, permissions: ["book:publish"] } });
    await waitFor(() => expect(queryClient.getQueryData(qk.permissions)).toBeDefined());
    await screen.findByRole("link", { name: "The Silent Signal" });
    expect(screen.queryByRole("link", { name: "New book" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Import from LibriVox" })).toBeNull();
  });

  it("empty", async () => {
    serveBooks(() => page([]));
    renderView();
    expect(await screen.findByText("No books yet")).toBeInTheDocument();
    expect(screen.getByText("Add your first book or import one from LibriVox.")).toBeInTheDocument();
    expect(await screen.findAllByRole("link", { name: "New book" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Import from LibriVox" })).toHaveLength(2);
  });

  it("filtered empty", async () => {
    serveBooks((p) => page(p.has("status") ? [] : [item]));
    const { user } = renderView({ searchParams: "?status=ARCHIVED" });
    expect(await screen.findByText("No books match")).toBeInTheDocument();
    expect(screen.getByText("Try a different search or status.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: "The Silent Signal" })).toBeInTheDocument();
  });

  it("error, then a retry", async () => {
    server.use(http.get(`${API}/admin/books`, () => fail(403, "Forbidden", "FORBIDDEN")));
    const { user } = renderView();
    expect(await screen.findByText("We couldn't load books.")).toBeInTheDocument();
    serveBooks();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "The Silent Signal" })).toBeInTheDocument();
  });

  it("the status select filters, and shows the old rows as busy meanwhile", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.get(`${API}/admin/books`, async ({ request }) => {
        const status = new URL(request.url).searchParams.get("status");
        if (status) await gate;
        return ok(page([status ? second : item]));
      }),
    );
    // jsdom has no pointer capture or scrollIntoView, which Radix Select calls.
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.scrollIntoView = () => {};
    const { user, updates } = renderView();
    await screen.findByRole("link", { name: "The Silent Signal" });
    await user.click(screen.getByRole("combobox", { name: "Status" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "All statuses", "Draft", "Pending", "Published", "Archived",
    ]);
    await user.click(screen.getByRole("option", { name: "Draft" }));
    expect(updates.at(-1)?.searchParams.get("status")).toBe("DRAFT");
    expect(screen.getByRole("link", { name: "The Silent Signal" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("table", { name: "Books" })).toHaveAttribute("aria-busy", "true"));
    release();
    expect(await screen.findByRole("link", { name: "Harbor Lights" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Books" })).not.toHaveAttribute("aria-busy");
  });

  it("search is debounced into q", async () => {
    const seen = serveBooks();
    renderView();
    await screen.findByRole("link", { name: "The Silent Signal" });
    const box = screen.getByRole("searchbox", { name: "Search books" });
    expect(box).toHaveAttribute("placeholder", "Search title or author");
    fireEvent.change(box, { target: { value: "si" } });
    fireEvent.change(box, { target: { value: "sig" } });
    expect(seen).toHaveLength(1);
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]!.get("q")).toBe("sig");
  });

  it("load more adds the next page", async () => {
    serveBooks((p) => (p.get("cursor") ? page([second, item]) : page([item], "next1")));
    const { user } = renderView();
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("link", { name: "Harbor Lights" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "The Silent Signal" })).toHaveLength(1);
  });

  it("a phone gets a list, not a table", async () => {
    serveBooks();
    renderView({ desktop: false });
    const list = await screen.findByRole("list", { name: "Books" });
    const link = within(list).getByRole("link", { name: /The Silent Signal/ });
    expect(link).toHaveAttribute("href", "/admin/books/b1");
    expect(link).toHaveTextContent("3 chapters · 1 h 12 min");
    expect(screen.queryByRole("table", { name: "Books" })).toBeNull();
  });
});
