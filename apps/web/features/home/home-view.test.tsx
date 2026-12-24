import type { BookCard, ProgressItem } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlayer } from "@/features/player/store";
import type { BookDetail, HomeData, Me } from "@/lib/api-types";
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
  render(
    <QueryClientProvider client={qc}>
      <HomeView me={me} />
    </QueryClientProvider>,
  );
  return { qc };
}
const continuing = { book: b[0], chapterId: "c9", positionSec: 42, available: true } as ProgressItem;
const featured = () => screen.queryByRole("region", { name: "Featured books" });
const listen = (title: string) => screen.queryByRole("button", { name: `Listen to ${title}` });
const headings = () => screen.getAllByRole("heading").map((n) => n.textContent);

beforeEach(() => {
  h.playBook.mockReset();
  h.pendingSlug = null;
  h.perms = [];
  usePlayer.getState().close();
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

  it("home: greeting first, continue listening, no landing headline or band", () => {
    renderView(ada, { ...full, continueListening: [{ book: b[0], chapterId: "c1", positionSec: 30 } as never] });
    expect(headings().slice(0, 3)).toEqual(["Welcome back, Ada", "Continue listening", "New releases"]);
    expect(screen.queryByText("Great books, read aloud.")).not.toBeInTheDocument();
    expect(screen.queryByText("Ready when you are.")).not.toBeInTheDocument();
  });

  it("an empty name greets without a name", () => {
    renderView({ ...ada, user: { ...ada.user, name: "  " } }, full);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Welcome back$/);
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

  it("landing empty: headline without a carousel, no action, band stays", () => {
    renderView(null, empty);
    expect(screen.getByText("No books yet")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Great books, read aloud." })).toBeInTheDocument();
    expect(featured()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Listen to/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId("hero-skeleton")).not.toBeInTheDocument();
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
    expect(screen.getByTestId("hero-skeleton")).toBeInTheDocument();
    expect(featured()).not.toBeInTheDocument();
  });

  it("error shows the section error and Try again refetches", async () => {
    renderView(ada, "error");
    expect(await screen.findByText("We couldn't load books.")).toBeInTheDocument();
    expect(screen.queryByTestId("hero-skeleton")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back, Ada" })).toBeInTheDocument();
    server.use(http.get(`${API}/home`, () => ok(full)));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "New releases" })).toBeInTheDocument());
  });
});

describe("hero", () => {
  const cover = (n: number) =>
    within(featured()!).getByRole("link", { name: `Book ${n} by Author ${n}`, hidden: true });
  const dot = (n: number) => screen.getByRole("button", { name: `Show Book ${n}` });

  it("Listen plays the featured book by its slug", async () => {
    renderView(null, full);
    expect(listen("Book 1")).toHaveTextContent(/^Listen$/);
    await userEvent.click(listen("Book 1")!);
    expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" });
  });

  it("Resume plays the unfinished book from its place, and there is nothing to swipe", async () => {
    renderView(ada, { ...full, continueListening: [continuing] });
    // The first one is the hero's: it comes before the rows.
    const resume = screen.getAllByRole("button", { name: "Resume Book 1" })[0]!;
    expect(resume).toHaveTextContent(/^Resume$/);
    await userEvent.click(resume);
    expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" }, { chapterId: "c9", positionSec: 42 }, { resume: true });
    expect(screen.queryByRole("button", { name: /^Show / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /(Previous|Next) book/ })).not.toBeInTheDocument();
  });

  describe("while the player holds a book", () => {
    const load = (n: number, status: "playing" | "paused") =>
      act(() => usePlayer.setState({ book: { ...b[n - 1]!, chapters: [] } as unknown as BookDetail, status }));

    it("its own book playing: the button pauses it, then resumes it, and keeps the focus", async () => {
      renderView(ada, { ...full, continueListening: [continuing] });
      const button = screen.getAllByRole("button", { name: "Resume Book 1" })[0]!;
      load(1, "playing");
      expect(button).toHaveAccessibleName("Pause Book 1");
      expect(button).toHaveTextContent(/^Pause$/);

      await userEvent.click(button);
      expect(usePlayer.getState().status).toBe("paused");
      expect(h.playBook).not.toHaveBeenCalled();
      expect(button).toHaveAccessibleName("Resume Book 1");
      expect(button).toHaveFocus();

      await userEvent.click(button);
      expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" }, { chapterId: "c9", positionSec: 42 }, { resume: true });
    });

    it("its own book about to play: the button already pauses", () => {
      renderView(null, full);
      load(1, "paused");
      act(() => usePlayer.setState({ status: "loading", autoplay: true }));
      expect(screen.getByRole("button", { name: "Pause Book 1" })).toBeInTheDocument();
    });

    it("another book playing: the button still plays its own", async () => {
      renderView(null, full);
      load(2, "playing");
      await userEvent.click(listen("Book 1")!);
      expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" });
      expect(usePlayer.getState().status).toBe("playing");
      // The button follows the book on show.
      await userEvent.click(dot(2));
      expect(screen.getByRole("button", { name: "Pause Book 2" })).toBeInTheDocument();
    });

    it("its own book paused: Listen continues it", async () => {
      renderView(null, full);
      load(1, "paused");
      expect(listen("Book 1")).toHaveTextContent(/^Listen$/);
      await userEvent.click(listen("Book 1")!);
      expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-1" });
    });
  });

  it("only the hero button shows loading when it was the one pressed", async () => {
    renderView(null, full);
    h.pendingSlug = "book-1";
    await userEvent.click(listen("Book 1")!);
    expect(listen("Book 1")).toHaveAttribute("aria-busy", "true");
    for (const tile of screen.getAllByRole("button", { name: "Play Book 1" })) {
      expect(tile).not.toHaveAttribute("aria-busy");
    }
  });

  it("a pressed tile leaves the hero button alone", async () => {
    renderView(null, full);
    h.pendingSlug = "book-1";
    await userEvent.click(screen.getAllByRole("button", { name: "Play Book 1" })[0]!);
    expect(listen("Book 1")).not.toHaveAttribute("aria-busy");
  });

  it("a dot shows its book: title, author, button and cover", async () => {
    renderView(null, full);
    expect(screen.getAllByRole("button", { name: /^Show / })).toHaveLength(5);
    expect(dot(1)).toHaveAttribute("aria-current", "true");

    await userEvent.click(dot(3));

    const details = within(screen.getByTestId("hero-details"));
    expect(details.getByText("Book 3")).toBeInTheDocument();
    expect(details.getByText("Author 3")).toBeInTheDocument();
    expect(listen("Book 1")).not.toBeInTheDocument();
    await userEvent.click(listen("Book 3")!);
    expect(h.playBook).toHaveBeenLastCalledWith({ slug: "book-3" });
    expect(dot(3)).toHaveAttribute("aria-current", "true");
    expect(dot(1)).not.toHaveAttribute("aria-current");
  });

  it("only the current cover can be reached; the others are inert", async () => {
    renderView(null, full);
    const reachable = () => [1, 2, 3, 4, 5].filter((n) => !cover(n).closest("[inert]"));
    expect(reachable()).toEqual([1]);
    await userEvent.click(dot(2));
    expect(reachable()).toEqual([2]);
    expect(cover(2)).toHaveAttribute("href", "/books/book-2");
  });

  it("leaves the arrow keys to the player's shortcuts", () => {
    renderView(null, full);
    for (const target of [cover(1), screen.getByRole("button", { name: "Next book" })]) {
      target.focus();
      for (const key of ["ArrowRight", "ArrowLeft"]) {
        // fireEvent returns false when the event was defaultPrevented.
        expect(fireEvent.keyDown(target, { key })).toBe(true);
        expect(listen("Book 1")).toBeInTheDocument();
      }
    }
  });

  it("focus on a cover moves to the new one when the book changes", () => {
    renderView(null, full);
    cover(1).focus();
    // Like a swipe: the book changes and the focus stays on the old cover.
    fireEvent.click(dot(2));
    expect(cover(2)).toHaveFocus();
  });

  it("announces only the changes the listener makes", async () => {
    const { qc } = renderView(null, full);
    const live = () => document.querySelector("[aria-live]")!;
    expect(live()).toBeEmptyDOMElement();
    await userEvent.click(dot(2));
    expect(live()).toHaveTextContent("Book 2 by Author 2");
    // A refetch puts another book in the same place.
    act(() => qc.setQueryData(qk.home, { ...full, newReleases: b.slice(2) }));
    expect(await screen.findByRole("button", { name: "Listen to Book 4" })).toBeInTheDocument();
    expect(live()).toBeEmptyDOMElement();
  });

  it("the arrow buttons step through the books and keep focus at the ends", async () => {
    renderView(null, { ...full, newReleases: b.slice(0, 2) });
    const next = screen.getByRole("button", { name: "Next book" });
    expect(screen.getByRole("button", { name: "Previous book" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(next);
    expect(listen("Book 2")).toBeInTheDocument();
    expect(next).toHaveAttribute("aria-disabled", "true");
    expect(next).toHaveFocus();
  });

  it("one book: its cover links to it, with no dots or arrows", () => {
    renderView(null, { ...full, newReleases: [b[0]!] });
    expect(listen("Book 1")).toBeInTheDocument();
    expect(featured()).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book 1 by Author 1" })).toHaveAttribute("href", "/books/book-1");
    expect(screen.queryByRole("button", { name: /^Show |(Previous|Next) book/ })).not.toBeInTheDocument();
  });

  it("a shorter list after a refetch falls back to a book that exists", async () => {
    const { qc } = renderView(null, full);
    await userEvent.click(dot(5));
    act(() => qc.setQueryData(qk.home, { ...full, newReleases: b.slice(0, 2) }));
    expect(await screen.findByRole("button", { name: "Listen to Book 2" })).toBeInTheDocument();
  });

  it("starts at the first book again when the carousel comes back", async () => {
    const { qc } = renderView(null, full);
    const setReleases = (n: number) => act(() => qc.setQueryData(qk.home, { ...full, newReleases: b.slice(0, n) }));
    await userEvent.click(dot(4));
    setReleases(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Show / })).not.toBeInTheDocument());
    setReleases(5);
    expect(await screen.findByRole("button", { name: "Show Book 1" })).toHaveAttribute("aria-current", "true");
    expect(listen("Book 1")).toBeInTheDocument();
    await userEvent.click(dot(3));
    expect(listen("Book 3")).toBeInTheDocument();
  });

  it("a very long title is clamped and may break inside a word", () => {
    const title = "x".repeat(200);
    renderView(null, { ...empty, newReleases: [{ ...b[0]!, title }] });
    expect(within(screen.getByTestId("hero-details")).getByText(title)).toHaveClass("line-clamp-2", "break-words");
  });

  it("the featured title is not a heading", () => {
    renderView(null, full);
    expect(screen.queryByRole("heading", { name: "Book 1" })).not.toBeInTheDocument();
  });
});
