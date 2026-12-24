import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGate } from "@/features/auth/hooks/use-gate";
import { initialState, usePlayer } from "@/features/player/store";
import { API, ok } from "@/test/msw/envelope";
import { detailFixture, manyChapters } from "./book-fixtures";
import { listener, renderBook } from "./test-utils";

const h = vi.hoisted(() => ({ playBook: vi.fn() }));
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("next/navigation", () => ({ usePathname: () => "/books/the-silent-signal", useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/features/player/api/use-play-book", () => ({
  usePlayBook: () => ({ playBook: h.playBook, pending: false, pendingSlug: null }),
}));

const book = detailFixture;
const progressOn = (chapterId: string) =>
  http.get(`${API}/progress/:id`, () =>
    ok({
      progress: {
        id: "p1",
        userId: "u1",
        bookId: book.id,
        chapterId,
        positionSec: 10,
        completedAt: null,
        updatedAt: "2026-03-12T10:00:00.000Z",
      },
    }),
  );
const savedHandler = http.get(`${API}/library/:id`, () => ok({ saved: false }));

beforeEach(() => {
  h.playBook.mockReset();
  usePlayer.setState({ ...initialState });
  useGate.setState({ state: { open: false } });
});
afterEach(() => {
  vi.restoreAllMocks();
  usePlayer.setState({ ...initialState });
});

describe("about this book", () => {
  it("description renders as text", () => {
    renderBook({ book: { ...book, description: "<img src=x onerror=alert(1)>\n<script>alert(2)</script>" } });
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(screen.getByText("<script>alert(2)</script>")).toBeInTheDocument();
    expect(document.querySelector("img[src='x']")).toBeNull();
    expect(document.querySelector("main script, section script")).toBeNull();
  });

  it("newlines make paragraphs", () => {
    renderBook({ book: { ...book, description: "First.\n\nSecond.\nThird." } });
    const section = screen.getByRole("region", { name: "About this book" });
    expect(within(section).getAllByText(/First|Second|Third/)).toHaveLength(3);
  });

  it("is omitted when there is no description", () => {
    renderBook({ book: { ...book, description: null } });
    expect(screen.queryByRole("heading", { name: "About this book" })).not.toBeInTheDocument();
  });

  it("has no toggle while the text fits", () => {
    renderBook();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("clamp toggle", async () => {
    // jsdom has no layout: say the text is taller than its box.
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    renderBook({ book: { ...book, description: "word ".repeat(400) } });
    const more = screen.getByRole("button", { name: "Show more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(more);
    const less = screen.getByRole("button", { name: "Show less" });
    expect(less).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(less);
    expect(screen.getByRole("button", { name: "Show more" })).toBeInTheDocument();
  });
});

describe("chapters", () => {
  it("chapter rows play from the start of the chapter", async () => {
    renderBook();
    await userEvent.click(screen.getByRole("button", { name: "Play chapter 1: Static" }));
    expect(h.playBook).toHaveBeenCalledWith(book, { chapterId: "c1", positionSec: 0 });
  });

  it("shows the order, the title and the duration; a duration of 0 shows a dash", () => {
    renderBook();
    const row = screen.getByRole("button", { name: "Play chapter 2: Signal" });
    expect(row).toHaveTextContent("2");
    expect(row).toHaveTextContent("Signal");
    expect(row.closest("li")).toHaveTextContent("30:00");
    expect(screen.getByRole("button", { name: "Play chapter 3: Noise" }).closest("li")).toHaveTextContent("—");
  });

  it("the button's visible text is inside its accessible name (label in name)", () => {
    renderBook();
    const row = screen.getByRole("button", { name: "Play chapter 2: Signal" });
    // Duration and caption sit beside the button, so only the number and title are visible inside it (a space between them: axe joins text nodes without one).
    expect(row.textContent).toBe("2 Signal");
  });

  it("current chapter from progress: aria-current and Last played", async () => {
    renderBook({ me: listener, handlers: [progressOn("c2"), savedHandler] });
    const row = await screen.findByRole("button", { name: "Play chapter 2: Signal" });
    await vi.waitFor(() => expect(row).toHaveAttribute("aria-current", "true"));
    expect(row.closest("li")).toHaveTextContent("Last played");
    expect(screen.getByRole("button", { name: "Play chapter 1: Static" })).not.toHaveAttribute("aria-current");
  });

  it("the playing chapter says Now", async () => {
    usePlayer.setState({ book, chapterIndex: 1, status: "playing" });
    renderBook({ me: listener, handlers: [progressOn("c1"), savedHandler] });
    const row = screen.getByRole("button", { name: "Play chapter 2: Signal" });
    expect(row).toHaveAttribute("aria-current", "true");
    expect(row.closest("li")).toHaveTextContent("Now");
    expect(screen.getByRole("button", { name: "Play chapter 1: Static" })).not.toHaveAttribute("aria-current");
  });

  it("shows 20, then all", async () => {
    const chapters = manyChapters(117);
    renderBook({ book: { ...book, chapters } });
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(20);
    await userEvent.click(screen.getByRole("button", { name: "Show all 117 chapters" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(117);
    expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument();
  });

  it("a premium book's chapters are not playable", () => {
    renderBook({ book: { ...book, accessLevel: "PREMIUM" } });
    expect(screen.getByRole("button", { name: "Play chapter 1: Static" })).toBeDisabled();
  });
});
