import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { contrast } from "@/test/helpers/contrast";

import { BookCover } from "./book-cover";
import { coverMotif, coverPalette, coverPalettes } from "./cover-palette";

const book = { title: "Moby-Dick", authorName: "Herman Melville", coverUrl: null };
const titles = Array.from({ length: 40 }, (_, i) => `Book number ${i}`);

describe("coverPalette", () => {
  it("gives the same palette for the same seed", () => {
    expect(coverPalette("Moby-Dick")).toEqual(coverPalette("Moby-Dick"));
  });

  it("spreads titles over the palettes and motifs", () => {
    expect(coverPalettes.length).toBeGreaterThanOrEqual(8);
    expect(new Set(titles.map((title) => coverPalette(title).background)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(titles.map(coverMotif)).size).toBeGreaterThanOrEqual(3);
  });

  it.each(coverPalettes)("text is readable on $background", ({ background, foreground }) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("BookCover", () => {
  it("shows the image when there is one", () => {
    const { container } = render(
      <BookCover book={{ ...book, coverUrl: "http://localhost:8333/covers/x.jpg" }} size="tile" sizes="176px" />,
    );
    const image = container.querySelector("img");
    expect(image).toHaveAttribute("alt", "");
    expect(image).toHaveAttribute("sizes", "176px");
    expect(screen.queryByTestId("cover-fallback")).not.toBeInTheDocument();
  });

  it.each(["tile", "large"] as const)("designs a %s cover from the title and author", (size) => {
    render(<BookCover book={book} size={size} sizes="176px" />);
    const cover = screen.getByTestId("cover-fallback");
    expect(cover).toHaveAttribute("aria-hidden", "true");
    const title = within(cover).getByText("Moby-Dick");
    expect(title).toHaveClass("font-serif", "break-words");
    expect(title.className).toMatch(/\bline-clamp-\d/);
    expect(within(cover).getByText("Herman Melville")).toHaveClass("line-clamp-1");
  });

  it("clamps a 200-character title", () => {
    const title = "a".repeat(200);
    render(<BookCover book={{ ...book, title }} size="tile" sizes="176px" />);
    const line = screen.getByText(title);
    expect(line).toHaveClass("break-words");
    expect(line.className).toMatch(/\bline-clamp-\d/);
  });

  it.each([
    ["  moby-dick", "M"],
    ["élan", "É"],
    ["élan", "É"], // the accent as its own code point
    ["война и мир", "В"],
    ["源氏物語", "源"],
    ["👩‍🚀 in space", "👩‍🚀"],
    ["", ""],
    ["   ", ""],
  ])("a thumb of %j shows %j", (title, letter) => {
    render(<BookCover book={{ ...book, title }} size="thumb" sizes="48px" />);
    expect(screen.getByTestId("cover-fallback").textContent).toBe(letter);
  });

  it("an empty title still gives a cover", () => {
    render(<BookCover book={{ ...book, title: "" }} size="tile" sizes="176px" />);
    expect(screen.getByTestId("cover-fallback")).toHaveTextContent("Herman Melville");
  });

  it("rounds thumbs less than covers, and takes the caller's classes", () => {
    const { container, rerender } = render(<BookCover book={book} size="thumb" sizes="48px" className="size-12" />);
    expect(container.firstElementChild).toHaveClass("rounded-sm", "size-12", "overflow-hidden");
    rerender(<BookCover book={book} size="large" sizes="360px" />);
    expect(container.firstElementChild).toHaveClass("rounded-cover", "aspect-square");
  });
});
