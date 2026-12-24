import type { BookCard } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeData, Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { bookFixture } from "@/test/fixtures/book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({
  playBook: vi.fn(),
  pendingSlug: null as string | null,
  perms: [] as string[],
  signedIn: false,
}));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: h.pendingSlug !== null, pendingSlug: h.pendingSlug }),
}));
vi.mock("@/features/access-control/api/use-permissions", () => ({
  usePermissions: () => ({
    isLoading: false,
    isSignedIn: h.signedIn,
    can: (k: string) => h.perms.includes(k),
    canAny: (...ks: string[]) => ks.some((k) => h.perms.includes(k)),
  }),
}));

import { HomeView } from "@/features/home/components/home-view";
import { firstName } from "@/features/home/greeting";

const book = (n: number, cover: boolean): BookCard => ({
  ...bookFixture,
  id: `b${n}`,
  slug: `book-${n}`,
  title: `Book ${n}`,
  authorName: `Author ${n}`,
  coverUrl: cover ? `http://localhost:8333/covers/${n}.jpg` : null,
});
const b = [1, 2, 3, 4, 5, 6, 7].map((n) => book(n, n !== 2 && n !== 4));

const full: HomeData = {
  continueListening: [],
  newReleases: b,
  topRated: b.slice(5, 7),
  genreRows: [
    { genre: { id: "g1", name: "Fiction", slug: "fiction" }, books: [book(1, true)] },
    { genre: { id: "g2", name: "History", slug: "history" }, books: [book(3, true)] },
  ],
};
const empty: HomeData = { continueListening: [], newReleases: [], topRated: [], genreRows: [] };
const ada: Me = { user: { id: "u1", name: "Ada Lovelace", email: "a@e2e.test", image: null }, roles: [] } as unknown as Me;

function renderView(me: Me | null, data: HomeData | "error" | "pending") {
  h.signedIn = !!me;
  server.use(
    http.get(`${API}/home`, () => {
      if (data === "pending") return new Promise(() => {});
      return data === "error" ? fail(500, "boom") : ok(data);
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (data !== "error" && data !== "pending") qc.setQueryData(qk.home, data);
  return render(
    <QueryClientProvider client={qc}>
      <HomeView me={me} />
    </QueryClientProvider>,
  );
}
const headings = () => screen.getAllByRole("heading").map((n) => n.textContent);

beforeEach(() => {
  h.playBook.mockReset();
  h.pendingSlug = null;
  h.perms = [];
});
const realScrollIntoView = Element.prototype.scrollIntoView;
afterEach(() => {
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = realScrollIntoView;
});

describe("firstName", () => {
  it("takes the first word", () => {
    expect(firstName("  Ada  Lovelace")).toBe("Ada");
    expect(firstName("")).toBe("");
  });
});

describe("HomeView", () => {
  it("landing: headings in spec order", () => {
    renderView(null, full);
    expect(headings()).toEqual([
      "Great books, read aloud.",
      "New releases",
      "Top rated",
      "Fiction",
      "History",
      "Ready when you are.",
    ]);
  });

  it("the hero heading reads as one sentence", () => {
    renderView(null, full);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName("Great books, read aloud.");
  });

  it("home: greeting first, continue listening, no hero or band", () => {
    renderView(ada, { ...full, continueListening: [{ book: b[0], chapterId: "c1", positionSec: 30 } as never] });
    expect(headings().slice(0, 3)).toEqual(["Welcome back, Ada", "Continue listening", "New releases"]);
    expect(screen.queryByText("Great books, read aloud.")).not.toBeInTheDocument();
    expect(screen.queryByText("Ready when you are.")).not.toBeInTheDocument();
  });

  it("an empty name greets without a name", () => {
    renderView({ ...ada, user: { ...ada.user, name: "  " } }, full);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Welcome back$/);
  });

  it("the cover cluster takes the first 4 books that have a cover", () => {
    renderView(null, full);
    const links = within(screen.getByTestId("cover-cluster")).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual([
      "Book 1 by Author 1",
      "Book 3 by Author 3",
      "Book 5 by Author 5",
      "Book 6 by Author 6",
    ]);
  });

  it("the cluster is hidden with fewer than 4 covers", () => {
    renderView(null, { ...full, newReleases: b.slice(0, 5) });
    expect(screen.queryByTestId("cover-cluster")).not.toBeInTheDocument();
  });

  it("Show all links", () => {
    renderView(ada, { ...full, continueListening: [{ book: b[0], chapterId: "c1", positionSec: 30 } as never] });
    const href = (name: string) =>
      within(screen.getByRole("region", { name })).getByRole("link", { name: /Show all/ }).getAttribute("href");
    expect(href("Continue listening")).toBe("/library?tab=in_progress");
    expect(href("Fiction")).toBe("/browse?genre=fiction");
    expect(href("New releases")).toBe("/browse?sort=newest");
    expect(href("Top rated")).toBe("/browse?sort=top_rated");
  });

  it("play: catalogue tiles pass the slug, continue tiles resume at their place", async () => {
    renderView(ada, { ...full, continueListening: [{ book: b[0], chapterId: "c9", positionSec: 42 } as never] });
    const region = (name: string) => within(screen.getByRole("region", { name }));
    await userEvent.click(region("Continue listening").getByRole("button", { name: "Resume Book 1" }));
    expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" }, { chapterId: "c9", positionSec: 42 }, { resume: true });
    await userEvent.click(region("Top rated").getByRole("button", { name: "Play Book 6" }));
    expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-6" });
  });

  it("only the pressed tile shows loading when a book is in two rows", async () => {
    renderView(null, full);
    const fiction = () => within(screen.getByRole("region", { name: "Fiction" }));
    const fresh = () => within(screen.getByRole("region", { name: "New releases" }));
    h.pendingSlug = "book-1";
    await userEvent.click(fiction().getByRole("button", { name: "Play Book 1" }));
    expect(fiction().getByRole("button", { name: "Play Book 1" })).toHaveAttribute("aria-busy", "true");
    expect(fresh().getByRole("button", { name: "Play Book 1" })).not.toHaveAttribute("aria-busy");
  });

  it("empty catalogue says so; Add a book needs book:create", async () => {
    renderView(ada, empty);
    expect(screen.getByText("No books yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a book" })).not.toBeInTheDocument();
  });

  it("empty catalogue offers Add a book to people who can create", () => {
    h.perms = ["book:create"];
    renderView(ada, empty);
    expect(screen.getByRole("link", { name: "Add a book" })).toHaveAttribute("href", "/admin/books/new");
  });

  it("landing empty: no cover cluster, no action, band stays", () => {
    renderView(null, empty);
    expect(screen.getByText("No books yet")).toBeInTheDocument();
    expect(screen.queryByTestId("cover-cluster")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a book" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ready when you are." })).toBeInTheDocument();
  });

  it("the same book in two rows produces no key warnings", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    renderView(null, full);
    expect(spy).not.toHaveBeenCalled();
  });

  it("Browse books scrolls to the catalogue and focuses the first row heading", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderView(null, full);
    await userEvent.click(screen.getByRole("link", { name: "Browse books" }));
    expect(screen.getByRole("heading", { name: "New releases" })).toHaveFocus();
    expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
  });

  it("Browse books is instant under reduced motion", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as never,
    );
    renderView(null, full);
    await userEvent.click(screen.getByRole("link", { name: "Browse books" }));
    expect(scroll).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  it("Browse books with no row focuses the catalogue region", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    renderView(null, empty);
    await userEvent.click(screen.getByRole("link", { name: "Browse books" }));
    expect(document.getElementById("catalogue")).toHaveFocus();
  });

  it("loading with no data: 3 skeleton rows of 6 tiles, busy, and no real rows", () => {
    renderView(null, "pending");
    const catalogue = document.getElementById("catalogue")!;
    expect(catalogue).toHaveAttribute("aria-busy", "true");
    expect(catalogue.querySelectorAll("[data-testid=row-skeleton]")).toHaveLength(3);
    expect(catalogue.querySelectorAll("[data-testid=row-skeleton] > ul > li")).toHaveLength(18);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(catalogue.querySelectorAll("h2, [data-testid=cover-fallback]")).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "New releases" })).not.toBeInTheDocument();
  });

  it("error shows the section error and Try again refetches", async () => {
    renderView(ada, "error");
    expect(await screen.findByText("We couldn't load books.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back, Ada" })).toBeInTheDocument();
    server.use(http.get(`${API}/home`, () => ok(full)));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "New releases" })).toBeInTheDocument());
  });
});
