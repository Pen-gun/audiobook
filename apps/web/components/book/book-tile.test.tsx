import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { bookFixture } from "@/test/fixtures/book";

import { BookTile, BookTileSkeleton } from "./book-tile";

describe("BookTile", () => {
  it("renders title, author and link to /books/{slug}", () => {
    render(<BookTile book={bookFixture} />);
    const link = screen.getByRole("link", { name: /Moby-Dick/ });
    expect(link).toHaveAttribute("href", "/books/moby-dick");
    expect(screen.getByText("Herman Melville")).toBeInTheDocument();
  });

  it("renders typographic cover when coverUrl is null", () => {
    render(<BookTile book={{ ...bookFixture, coverUrl: null }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    const cover = screen.getByTestId("cover-fallback");
    expect(within(cover).getByText("Moby-Dick")).toHaveClass("font-serif");
  });

  it("clamps long titles", () => {
    const title = "a".repeat(200);
    render(<BookTile book={{ ...bookFixture, title }} />);
    const el = screen.getByText(title);
    expect(el).toHaveClass("line-clamp-2");
    expect(el).toHaveClass("break-words");
  });

  it("shows progress bar when progress given", () => {
    render(<BookTile book={bookFixture} progress={0.4} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
  });

  it("does not render a progress bar without progress", () => {
    render(<BookTile book={bookFixture} />);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("has no play button without onPlay", () => {
    render(<BookTile book={bookFixture} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("play button is outside the link and calls onPlay", async () => {
    const onPlay = vi.fn();
    render(<BookTile book={bookFixture} onPlay={onPlay} />);
    const button = screen.getByRole("button", { name: "Play Moby-Dick" });
    expect(screen.getByRole("link", { name: /Moby-Dick/ })).not.toContainElement(button);
    await userEvent.click(button);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("play button takes a custom label and a loading state", () => {
    render(<BookTile book={bookFixture} onPlay={vi.fn()} playLabel="Resume Moby-Dick" playLoading />);
    expect(screen.getByRole("button", { name: "Resume Moby-Dick" })).toHaveAttribute("aria-busy", "true");
  });

  it("skeleton uses motion-safe pulse", () => {
    const { container } = render(<BookTileSkeleton />);
    expect(container.firstElementChild).toHaveClass("motion-safe:animate-pulse");
  });

  it("skeleton reserves two title lines and one author line, in the tile's own text size", () => {
    render(<BookTileSkeleton />);
    const lines = screen.getAllByTestId("skeleton-line");
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(line).toHaveClass("text-small");
  });
});
