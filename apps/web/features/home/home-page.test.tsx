import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "@/lib/query-client";
import { qk } from "@/lib/query-keys";
import { bookFixture } from "@/test/fixtures/book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ me: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "a=1" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/lib/server/session", () => ({ getServerMe: async () => h.me }));

import Page, { generateMetadata } from "@/app/(main)/page";
import { meQueryFn } from "@/features/access-control/api/use-me";
import { homeQuery } from "@/features/home/home-query";
import { prefetchDehydrated } from "@/lib/server/prefetch";

const ada = { user: { id: "u1", name: "Ada Lovelace", email: "a@e2e.test", image: null }, roles: [] };
const home = {
  continueListening: [],
  newReleases: [bookFixture],
  topRated: [],
  genreRows: [{ genre: { id: "g1", name: "Science Fiction", slug: "science-fiction" }, books: [bookFixture] }],
};

function wrap(qc: QueryClient) {
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}
const plainClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeEach(() => {
  h.me = null;
});

describe("home page", () => {
  it("server fetch failure renders the section error, not the error boundary, and Try again refetches", async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/home`, () => {
        calls += 1;
        return calls <= 2 ? fail(500, "boom") : ok(home);
      }),
    );
    render(await Page(), { wrapper: wrap(plainClient()) });
    expect(screen.getByRole("heading", { level: 1, name: "Great books, read aloud." })).toBeInTheDocument();
    expect(await screen.findByText("We couldn't load books.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "New releases" })).toBeInTheDocument();
  });

  it("a prefetched home renders at once and the client makes no request", async () => {
    h.me = ada;
    let calls = 0;
    server.use(http.get(`${API}/home`, () => ok(home)));
    const ui = await Page();
    server.use(
      http.get(`${API}/home`, () => {
        calls += 1;
        return ok(home);
      }),
    );
    render(ui, { wrapper: wrap(makeQueryClient({ onBanned: vi.fn() })) });
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back, Ada" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "New releases" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Show all/ }).map((a) => a.getAttribute("href"))).toEqual([
      "/browse?sort=newest",
      "/browse?genre=science-fiction",
    ]);
    expect(calls).toBe(0);
  });

  it("does not dehydrate a failed prefetch as data", async () => {
    server.use(http.get(`${API}/home`, () => fail(500, "boom")));
    const qc = plainClient();
    render(await Page(), { wrapper: wrap(qc) });
    await screen.findByText("We couldn't load books.");
    expect(qc.getQueryData(qk.home)).toBeUndefined();
  });

  it.each([
    ["signed in", ada],
    ["signed out", null],
  ])("the first client me does not purge hydrated home (%s)", async (_label, me) => {
    h.me = me;
    server.use(http.get(`${API}/home`, () => ok(home)));
    server.use(http.get(`${API}/me`, () => (me ? ok(me) : fail(401, "Unauthorized"))));
    const qc = makeQueryClient({ onBanned: vi.fn() });
    render(await Page(), { wrapper: wrap(qc) });
    await act(async () => {
      await qc.fetchQuery({ queryKey: qk.me, queryFn: meQueryFn });
    });
    await waitFor(() => expect(qc.getQueryData(qk.me)).toEqual(me));
    expect(qc.getQueryData(qk.home)).toEqual(home);
    expect(screen.getByRole("heading", { name: "New releases" })).toBeInTheDocument();
  });
});

describe("prefetchDehydrated", () => {
  it("returns no dehydrated queries when the fetch fails", async () => {
    server.use(http.get(`${API}/home`, () => fail(500, "boom")));
    const state = await prefetchDehydrated(homeQuery);
    expect(state.queries).toEqual([]);
  });

  it("dehydrates the data under the definition's key when it succeeds", async () => {
    server.use(http.get(`${API}/home`, () => ok(home)));
    const state = await prefetchDehydrated(homeQuery);
    expect(state.queries.map((q) => [q.queryKey, q.state.data])).toEqual([[qk.home, home]]);
  });
});

describe("generateMetadata", () => {
  it("the landing title is absolute, home goes through the template", async () => {
    expect(await generateMetadata()).toEqual({ title: { absolute: "Earmark · Audiobooks, free to stream." } });
    h.me = ada;
    expect(await generateMetadata()).toEqual({ title: "Home" });
  });
});
