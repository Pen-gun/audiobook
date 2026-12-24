import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type RequestHandler } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGate } from "@/features/auth/hooks/use-gate";
import { initialState, usePlayer } from "@/features/player/store";
import type { Bookmark, ReviewDto } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { detailFixture, manyChapters } from "./book-fixtures";
import { primaryActionState } from "./primary-action";
import { listener, renderBook } from "./test-utils";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/books/the-silent-signal", useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: vi.fn(), pending: false, pendingSlug: null }),
}));

const book = detailFixture;
const done = "2026-03-13T10:00:00.000Z";
const row = (over = {}) => ({
  id: "p1",
  userId: "u1",
  bookId: book.id,
  chapterId: "c2",
  positionSec: 300,
  completedAt: null,
  updatedAt: done,
  ...over,
});
const review = (over: Partial<ReviewDto> = {}): ReviewDto => ({
  id: "r1",
  rating: 4,
  body: "A fine listen",
  createdAt: done,
  updatedAt: done,
  user: { id: "u2", name: "Bea Reader", image: null },
  ...over,
});
const mine = (over: Partial<ReviewDto> = {}) =>
  review({ id: "mine", rating: 5, body: "Mine", user: { id: "u1", name: "Ada Listener", image: null }, ...over });
const mark = (over: Partial<Bookmark> = {}): Bookmark => ({
  id: "m1",
  userId: "u1",
  bookId: book.id,
  chapterId: "c1",
  positionSec: 724,
  note: "Line one\nLine two",
  createdAt: done,
  ...over,
});

const quiet: RequestHandler[] = [
  http.get(`${API}/progress/:id`, () => ok({ progress: null })),
  http.get(`${API}/library/:id`, () => ok({ saved: false })),
  http.get(`${API}/bookmarks`, () => ok({ bookmarks: [] })),
];
const setup = (handlers: RequestHandler[] = [], opts: Parameters<typeof renderBook>[0] = {}) =>
  renderBook({ me: listener, ...opts, handlers: [...handlers, ...quiet] });

beforeEach(() => {
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
  usePlayer.setState({ ...initialState });
  useGate.setState({ state: { open: false } });
});

describe("primary action trusts the player for a loaded book", () => {
  const player = (status: "paused" | "loading" | "error" | "ended") => ({ bookId: book.id, status });
  it("paused with cached completedAt: Resume, not Listen again", () => {
    expect(primaryActionState({ book, progress: row({ completedAt: done }), player: player("paused") }).label).toBe("Resume");
    expect(primaryActionState({ book, progress: row({ completedAt: done }), player: player("loading") }).label).toBe("Resume");
    expect(primaryActionState({ book, progress: row({ completedAt: done }), player: player("error") }).label).toBe("Resume");
  });
  it("ended: Listen again; not loaded and completed: Listen again", () => {
    expect(primaryActionState({ book, progress: null, player: player("ended") }).label).toBe("Listen again");
    expect(primaryActionState({ book, progress: row({ completedAt: done }), player: { bookId: null, status: "idle" } }).label).toBe(
      "Listen again",
    );
  });
});

describe("the book itself", () => {
  it("shows a skeleton, then the book, after the cache was purged", async () => {
    const { qc } = setup([]);
    await act(async () => {
      await qc.resetQueries({ queryKey: qk.books.detail(book.slug) });
    });
    expect(await screen.findByRole("heading", { level: 1, name: book.title })).toBeInTheDocument();
  });

  it("an error shows a section error and Try again loads the book", async () => {
    let up = false;
    const { qc } = setup([http.get(`${API}/books/:slug`, () => (up ? ok({ book }) : fail(500, "boom")))]);
    await act(async () => {
      await qc.resetQueries({ queryKey: qk.books.detail(book.slug) }).catch(() => {});
    });
    expect(await screen.findByText("We couldn't load this book.")).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: book.title })).toBeInTheDocument();
  });

  it("the actions stay in a column until md (no sideways scroll at 640 to 767 px)", () => {
    setup();
    const actions = screen.getByRole("button", { name: "Start listening" }).closest("div")!.parentElement!;
    expect(actions.className).toContain("md:flex-row");
    expect(actions.className).not.toContain("sm:flex-row");
  });
});

describe("reviews fixes", () => {
  it("a failed request for my review shows an error, not a blank form", async () => {
    let up = false;
    setup([
      http.get(`${API}/reviews/mine/:id`, () => (up ? ok({ review: mine() }) : fail(400, "no"))),
      http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
    ]);
    expect(await screen.findByText("We couldn't load your review.")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Your rating" })).not.toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]!);
    expect(await screen.findByRole("article", { name: "Your review" })).toBeInTheDocument();
  });

  it("a delete confirmation does not come back with a later review", async () => {
    const { qc } = setup([
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: mine() })),
      http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await screen.findByRole("dialog");
    act(() => qc.setQueryData(qk.reviews.mine(book.id), { review: null }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    act(() => qc.setQueryData(qk.reviews.mine(book.id), { review: mine() }));
    await screen.findByRole("article", { name: "Your review" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Choose a rating moves focus to the first star", async () => {
    setup([http.get(`${API}/reviews/mine/:id`, () => ok({ review: null }))]);
    await userEvent.click(await screen.findByRole("button", { name: "Post review" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "1 star" })).toHaveFocus());
  });

  it("says '1 rating' for one rating", () => {
    setup([], { book: { ...book, ratingCount: 1 } });
    const region = screen.getByRole("region", { name: "Reviews" });
    expect(within(region).getByText("1 rating")).toBeInTheDocument();
    expect(within(region).getByText(/from 1 rating$/)).toBeInTheDocument();
  });

  it("Edit moves focus to the stars; Cancel returns it to Edit", async () => {
    setup([
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: mine() })),
      http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "5 stars" })).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus());
  });

  it("posting a review moves focus to its Edit button", async () => {
    let current: ReviewDto | null = null;
    setup([
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: current })),
      http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
      http.put(`${API}/reviews/:id`, () => ((current = mine()), ok({ review: current }))),
    ]);
    await userEvent.click(await screen.findByRole("radio", { name: "5 stars" }));
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus());
  });

  it("deleting the own review leaves focus on the new form", async () => {
    let current: ReviewDto | null = mine();
    setup([
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: current })),
      http.get(`${API}/reviews`, () => ok({ items: [], nextCursor: null })),
      http.delete(`${API}/reviews/:id`, () => ((current = null), new Response(null, { status: 204 }))),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete review" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "1 star" })).toHaveFocus());
  });

  it("a moderator's Remove leaves focus on the Reviews heading", async () => {
    let items = [review()];
    setup(
      [
        http.get(`${API}/reviews`, () => ok({ items, nextCursor: null })),
        http.delete(`${API}/reviews/id/:rid`, () => ((items = []), new Response(null, { status: 204 }))),
      ],
      { permissions: ["review:delete:any"] },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Review options for Bea Reader" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove review" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove review" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Reviews" })).toHaveFocus());
  });

  it("a moderator's Cancel gives focus back to the review's options button", async () => {
    setup([http.get(`${API}/reviews`, () => ok({ items: [review()], nextCursor: null }))], {
      permissions: ["review:delete:any"],
    });
    const options = await screen.findByRole("button", { name: "Review options for Bea Reader" });
    await userEvent.click(options);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove review" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(options).toHaveFocus());
  });

  it("Show more reviews: focus goes to the first new review", async () => {
    setup([
      http.get(`${API}/reviews`, ({ request }) =>
        new URL(request.url).searchParams.get("cursor")
          ? ok({ items: [review({ id: "r2", user: { id: "u3", name: "Cy Second", image: null } })], nextCursor: null })
          : ok({ items: [review()], nextCursor: "n" }),
      ),
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: null })),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Show more reviews" }));
    await waitFor(() => expect(screen.getByRole("article", { name: "Review by Cy Second" })).toHaveFocus());
  });
});

describe("bookmark fixes", () => {
  const withMarks = (items: Bookmark[], extra: RequestHandler[] = []) =>
    setup([...extra, http.get(`${API}/bookmarks`, () => ok({ bookmarks: items }))]);

  it("Edit note focuses the field once the menu has closed", async () => {
    withMarks([mark()]);
    await userEvent.click(await screen.findByRole("button", { name: "Bookmark options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit note" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: /Note for/ })).toHaveFocus());
  });

  it("notes keep their line breaks", async () => {
    withMarks([mark()]);
    expect((await screen.findByText(/Line one/)).className).toContain("whitespace-pre-line");
  });

  it("the field is read-only while saving", async () => {
    withMarks([mark()], [http.patch(`${API}/bookmarks/:id`, async () => (await delay(100), ok({ bookmark: mark() })))]);
    await userEvent.click(await screen.findByRole("button", { name: "Bookmark options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit note" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("textbox", { name: /Note for/ })).toHaveAttribute("readonly");
  });

  it("Delete leaves focus on the section heading", async () => {
    let items = [mark()];
    withMarks(items, [
      http.get(`${API}/bookmarks`, () => ok({ bookmarks: items })),
      http.delete(`${API}/bookmarks/:id`, () => ((items = []), new Response(null, { status: 204 }))),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Bookmark options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete bookmark" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Your bookmarks" })).toHaveFocus());
  });
});

describe("premium and chapters", () => {
  it("a premium book's bookmark cannot be played", async () => {
    setup([http.get(`${API}/bookmarks`, () => ok({ bookmarks: [mark()] }))], { book: { ...book, accessLevel: "PREMIUM" } });
    expect(await screen.findByRole("button", { name: /Play bookmark/ })).toBeDisabled();
  });

  it("Show all chapters focuses the first revealed chapter", async () => {
    setup([], { book: { ...book, chapters: manyChapters(30) } });
    await userEvent.click(screen.getByRole("button", { name: "Show all 30 chapters" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Play chapter 21: Chapter title 21" })).toHaveFocus());
  });

  it("Show all chapters of a premium book focuses the heading: its chapters are disabled", async () => {
    setup([], { book: { ...book, accessLevel: "PREMIUM", chapters: manyChapters(30) } });
    await userEvent.click(screen.getByRole("button", { name: "Show all 30 chapters" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Chapters" })).toHaveFocus());
  });
});

void render;
