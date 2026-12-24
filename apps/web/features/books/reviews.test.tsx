import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type RequestHandler } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGate } from "@/features/auth/hooks/use-gate";
import { initialState, usePlayer } from "@/features/player/store";
import type { ReviewDto } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { detailFixture } from "./book-fixtures";
import { listener, renderBook } from "./test-utils";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/books/the-silent-signal", useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: vi.fn(), pending: false, pendingSlug: null }),
}));

const book = detailFixture;
const review = (over: Partial<ReviewDto> = {}): ReviewDto => ({
  id: "r1",
  rating: 4,
  body: "A fine listen",
  createdAt: "2026-03-12T09:00:00.000Z",
  updatedAt: "2026-03-12T09:00:00.000Z",
  user: { id: "u2", name: "Bea Reader", image: null },
  ...over,
});
const mine = (over: Partial<ReviewDto> = {}) =>
  review({ id: "mine", rating: 5, body: "Mine, loved it", user: { id: "u1", name: "Ada Listener", image: null }, ...over });

const quiet = [
  http.get(`${API}/progress/:id`, () => ok({ progress: null })),
  http.get(`${API}/library/:id`, () => ok({ saved: false })),
  http.get(`${API}/bookmarks`, () => ok({ bookmarks: [] })),
];
const list = (items: ReviewDto[], nextCursor: string | null = null) =>
  http.get(`${API}/reviews`, () => ok({ items, nextCursor }));
const myReview = (r: ReviewDto | null) => http.get(`${API}/reviews/mine/:id`, () => ok({ review: r }));

function setup(handlers: RequestHandler[] = [], opts: { me?: typeof listener | null; permissions?: string[]; book?: typeof book } = {}) {
  return renderBook({ me: listener, ...opts, handlers: [...handlers, ...quiet] });
}

beforeEach(() => {
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
  usePlayer.setState({ ...initialState });
  useGate.setState({ state: { open: false } });
});

const reviewsRegion = () => screen.getByRole("region", { name: "Reviews" });

describe("rating summary", () => {
  it("shows the average, the count, and a spoken sentence", () => {
    setup();
    const region = reviewsRegion();
    expect(within(region).getByText("4.7")).toBeInTheDocument();
    expect(within(region).getByText("1,204 ratings")).toBeInTheDocument();
    expect(within(region).getByText("Rated 4.7 out of 5 from 1,204 ratings")).toHaveClass("sr-only");
  });

  it("is hidden without ratings", () => {
    setup([], { book: { ...book, ratingCount: 0 } });
    expect(screen.queryByText(/Rated .* out of 5/)).not.toBeInTheDocument();
  });
});

describe("review list", () => {
  it("empty: No reviews yet", async () => {
    setup([list([]), myReview(null)]);
    expect(await screen.findByText("No reviews yet")).toBeInTheDocument();
    expect(screen.getByText("Be the first to share what you thought.")).toBeInTheDocument();
  });

  it("shows name, stars, date and the body as plain text", async () => {
    setup([list([review({ body: "<img src=x onerror=alert(1)> **bold**" })]), myReview(null)]);
    const item = await screen.findByRole("article", { name: "Review by Bea Reader" });
    expect(within(item).getByRole("img", { name: "4 out of 5 stars" })).toBeInTheDocument();
    expect(within(item).getByText(`· ${formatDate("2026-03-12T09:00:00.000Z")}`)).toBeInTheDocument();
    expect(within(item).getByText("<img src=x onerror=alert(1)> **bold**")).toBeInTheDocument();
    expect(item.querySelector("img[src='x']")).toBeNull();
  });

  it("a null body shows just the rating", async () => {
    setup([list([review({ body: null })]), myReview(null)]);
    const item = await screen.findByRole("article", { name: "Review by Bea Reader" });
    expect(within(item).queryByText("A fine listen")).not.toBeInTheDocument();
  });

  it("error: says so and Try again reloads", async () => {
    let calls = 0;
    setup([
      http.get(`${API}/reviews`, () => {
        calls += 1;
        return calls === 1 ? fail(400, "nope") : ok({ items: [review()], nextCursor: null });
      }),
      myReview(null),
    ]);
    expect(await screen.findByText("We couldn't load reviews.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Bea Reader")).toBeInTheDocument();
  });

  it("pagination: 10 per page, Show more reviews sends the cursor, and a repeated review shows once", async () => {
    const seen: (string | null)[] = [];
    const limits: (string | null)[] = [];
    setup([
      http.get(`${API}/reviews`, ({ request }) => {
        const url = new URL(request.url);
        seen.push(url.searchParams.get("cursor"));
        limits.push(url.searchParams.get("limit"));
        return url.searchParams.get("cursor")
          ? ok({ items: [review({ id: "r1" }), review({ id: "r2", user: { id: "u3", name: "Cy Second", image: null } })], nextCursor: null })
          : ok({ items: [review({ id: "r1" })], nextCursor: "abc" });
      }),
      myReview(null),
    ]);
    await screen.findByText("Bea Reader");
    await userEvent.click(screen.getByRole("button", { name: "Show more reviews" }));
    expect(await screen.findByText("Cy Second")).toBeInTheDocument();
    expect(seen).toEqual([null, "abc"]);
    expect(limits).toEqual(["10", "10"]);
    expect(screen.getAllByText("Bea Reader")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show more reviews" })).not.toBeInTheDocument();
  });
});

describe("review form", () => {
  it("rating required", async () => {
    let puts = 0;
    setup([list([]), myReview(null), http.put(`${API}/reviews/:id`, () => ((puts += 1), ok({ review: mine() })))]);
    await userEvent.click(await screen.findByRole("button", { name: "Post review" }));
    expect(await screen.findByText("Choose a rating.")).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  it("star input keyboard", async () => {
    setup([list([]), myReview(null)]);
    const group = await screen.findByRole("radiogroup", { name: "Your rating" });
    expect(within(group).getAllByRole("radio")).toHaveLength(5);
    within(group).getByRole("radio", { name: "1 star" }).focus();
    // Radix moves focus in a timeout and checks the radio only while the arrow key is still down, so each
    // press is held until focus has arrived (a real key press lasts long enough).
    for (const next of ["2 stars", "3 stars", "4 stars"]) {
      await userEvent.keyboard("{ArrowRight>}");
      await waitFor(() => expect(within(group).getByRole("radio", { name: next })).toHaveFocus());
      await userEvent.keyboard("{/ArrowRight}");
    }
    await waitFor(() => expect(within(group).getByRole("radio", { name: "4 stars" })).toBeChecked());
  });

  it("post once, and invalidate the listed keys", async () => {
    const bodies: unknown[] = [];
    let current: ReviewDto | null = null;
    const { qc } = setup([
      list([]),
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: current })),
      http.put(`${API}/reviews/:id`, async ({ request }) => {
        bodies.push(await request.json());
        await delay(50);
        current = mine({ rating: 4, body: "Loved it" });
        return ok({ review: current });
      }),
    ]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    await userEvent.click(await screen.findByRole("radio", { name: "4 stars" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Review (optional)" }), "Loved it");
    await userEvent.dblClick(screen.getByRole("button", { name: "Post review" }));
    const own = await screen.findByRole("article", { name: "Your review" });
    expect(within(own).getByText("Loved it")).toBeInTheDocument();
    expect(bodies).toEqual([{ rating: 4, body: "Loved it" }]);
    await waitFor(() => {
      const keys = invalidate.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
      for (const key of [qk.reviews.list(book.id), qk.reviews.mine(book.id), qk.books.detail(book.slug), qk.home]) {
        expect(keys).toContain(JSON.stringify(key));
      }
    });
  });

  it("a rating alone is sent without a body", async () => {
    const bodies: unknown[] = [];
    setup([
      list([]),
      myReview(null),
      http.put(`${API}/reviews/:id`, async ({ request }) => {
        bodies.push(await request.json());
        return ok({ review: mine({ body: null }) });
      }),
    ]);
    await userEvent.click(await screen.findByRole("radio", { name: "5 stars" }));
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));
    await waitFor(() => expect(bodies).toEqual([{ rating: 5 }]));
  });

  it("rate limited: a toast, the text stays", async () => {
    setup([list([]), myReview(null), http.put(`${API}/reviews/:id`, () => fail(429, "Too many requests"))]);
    await userEvent.click(await screen.findByRole("radio", { name: "3 stars" }));
    const field = screen.getByRole("textbox", { name: "Review (optional)" });
    await userEvent.type(field, "Keep me");
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many requests"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
    expect(field).toHaveValue("Keep me");
    expect(screen.getByRole("radio", { name: "3 stars" })).toBeChecked();
  });

  it("another failure shows the API message under the form, not as a toast", async () => {
    setup([list([]), myReview(null), http.put(`${API}/reviews/:id`, () => fail(404, "Book not found", "BOOK_NOT_FOUND"))]);
    await userEvent.click(await screen.findByRole("radio", { name: "3 stars" }));
    await userEvent.click(screen.getByRole("button", { name: "Post review" }));
    expect(await screen.findByText("Book not found")).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("signed out shows Rate this book, which opens the gate", async () => {
    setup([list([])], { me: null });
    await userEvent.click(await screen.findByRole("button", { name: "Rate this book" }));
    expect(await screen.findByRole("heading", { name: "Sign up to rate this book" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Your rating" })).not.toBeInTheDocument();
  });
});

describe("own review", () => {
  it("is shown first, labelled Your review, and not repeated in the list", async () => {
    setup([list([mine(), review()]), myReview(mine())]);
    const own = await screen.findByRole("article", { name: "Your review" });
    expect(within(own).getByText("Mine, loved it")).toBeInTheDocument();
    expect(within(own).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(await screen.findByText("Bea Reader")).toBeInTheDocument();
    expect(screen.getAllByText("Mine, loved it")).toHaveLength(1);
    expect(screen.queryByRole("radiogroup", { name: "Your rating" })).not.toBeInTheDocument();
  });

  it("Edit opens the form with the review, Save review sends PUT", async () => {
    const bodies: unknown[] = [];
    let current = mine();
    setup([
      list([]),
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: current })),
      http.put(`${API}/reviews/:id`, async ({ request }) => {
        bodies.push(await request.json());
        current = mine({ rating: 2, body: "Changed" });
        return ok({ review: current });
      }),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.getByRole("radio", { name: "5 stars" })).toBeChecked();
    const field = screen.getByRole("textbox", { name: "Review (optional)" });
    expect(field).toHaveValue("Mine, loved it");
    await userEvent.click(screen.getByRole("radio", { name: "2 stars" }));
    await userEvent.clear(field);
    await userEvent.type(field, "Changed");
    await userEvent.click(screen.getByRole("button", { name: "Save review" }));
    await waitFor(() => expect(bodies).toEqual([{ rating: 2, body: "Changed" }]));
    expect(await screen.findByText("Changed")).toBeInTheDocument();
  });

  it("Cancel closes the edit without a request", async () => {
    setup([list([]), myReview(mine())]);
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Mine, loved it")).toBeInTheDocument();
  });

  it("Delete asks first, then sends DELETE for the book", async () => {
    let path = "";
    let mineReview: ReviewDto | null = mine();
    setup([
      list([]),
      http.get(`${API}/reviews/mine/:id`, () => ok({ review: mineReview })),
      http.delete(`${API}/reviews/:id`, ({ request }) => {
        path = new URL(request.url).pathname;
        mineReview = null;
        return new Response(null, { status: 204 });
      }),
    ]);
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete your review?" });
    expect(within(dialog).getByText("This can't be undone.")).toBeInTheDocument();
    expect(path).toBe("");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete review" }));
    await waitFor(() => expect(path).toBe(`/api/reviews/${book.id}`));
    expect(await screen.findByRole("radiogroup", { name: "Your rating" })).toBeInTheDocument();
  });

  it("a failed delete keeps the review and tells the user in the dialog", async () => {
    setup([list([]), myReview(mine()), http.delete(`${API}/reviews/:id`, () => fail(500, "Could not delete"))]);
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete review" }));
    expect(await within(dialog).findByText("Could not delete")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Your review", hidden: true })).toBeInTheDocument();
  });
});

describe("moderation", () => {
  const moderator = ["review:delete:any"];

  it("a moderator can remove another person's review, after confirming", async () => {
    let path = "";
    let items = [review()];
    setup(
      [
        http.get(`${API}/reviews`, () => ok({ items, nextCursor: null })),
        myReview(null),
        http.delete(`${API}/reviews/id/:rid`, ({ request }) => {
          path = new URL(request.url).pathname;
          items = [];
          return new Response(null, { status: 204 });
        }),
      ],
      { permissions: moderator },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Review options for Bea Reader" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove review" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove this review?" });
    expect(within(dialog).getByText("It will be deleted for everyone. This can't be undone.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove review" }));
    await waitFor(() => expect(path).toBe("/api/reviews/id/r1"));
    await waitFor(() => expect(screen.queryByText("Bea Reader")).not.toBeInTheDocument());
  });

  it("not on the moderator's own review", async () => {
    setup([list([mine(), review()]), myReview(mine())], { permissions: moderator });
    await screen.findByText("Bea Reader");
    expect(await screen.findAllByRole("button", { name: /Review options/ })).toHaveLength(1);
    expect(within(screen.getByRole("article", { name: "Your review" })).queryByRole("button", { name: /Review options/ })).toBeNull();
  });

  it("a listener never sees it", async () => {
    setup([list([review()]), myReview(null)], { permissions: [] });
    await screen.findByText("Bea Reader");
    expect(screen.queryByRole("button", { name: /Review options/ })).not.toBeInTheDocument();
  });

  it("signed out never sees it", async () => {
    setup([list([review()])], { me: null });
    await screen.findByText("Bea Reader");
    expect(screen.queryByRole("button", { name: /Review options/ })).not.toBeInTheDocument();
  });

  it("a failed removal keeps the review and says why in the dialog", async () => {
    setup(
      [list([review()]), myReview(null), http.delete(`${API}/reviews/id/:rid`, () => fail(403, "Forbidden"))],
      { permissions: moderator },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Review options for Bea Reader" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove review" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove review" }));
    expect(await within(dialog).findByText("Forbidden")).toBeInTheDocument();
    expect(screen.getByText("Bea Reader")).toBeInTheDocument();
  });
});
