import { readFileSync } from "node:fs";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { contrast } from "@/test/helpers/contrast";

import { CoverBackdrop } from "./cover-backdrop";
import { coverPalette } from "./cover-palette";

const book = (name: string) => ({
  title: name,
  authorName: "Author",
  coverUrl: `http://localhost:8333/covers/${name}.jpg`,
});
/** The file each layer shows, bottom first. */
const layers = () =>
  screen.getAllByTestId("backdrop-layer").map((layer) => {
    const src = decodeURIComponent(layer.querySelector("img")?.getAttribute("src") ?? "");
    return /covers\/(\w+)\.jpg/.exec(src)?.[1];
  });

describe("CoverBackdrop", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is decorative and lets clicks through", () => {
    const { container } = render(<CoverBackdrop book={book("A")} />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).toHaveClass("absolute", "inset-0", "pointer-events-none");
    expect(container.querySelector("img")).toHaveAttribute("sizes", "64px");
  });

  it("ends on the last book after quick changes, with no stuck layers", () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    expect(layers()).toEqual(["A"]);
    rerender(<CoverBackdrop book={book("B")} />);
    expect(layers()).toEqual(["A", "B"]);
    act(() => void vi.advanceTimersByTime(100));
    rerender(<CoverBackdrop book={book("C")} />);
    expect(layers()).toEqual(["B", "C"]);
    act(() => void vi.advanceTimersByTime(550));
    expect(layers()).toEqual(["B", "C"]); // still fading
    act(() => void vi.advanceTimersByTime(150));
    expect(layers()).toEqual(["C"]);
  });

  it("goes back to the first book when the change is undone mid-fade", () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={book("B")} />);
    rerender(<CoverBackdrop book={book("A")} />);
    expect(layers()).toEqual(["B", "A"]);
    act(() => void vi.advanceTimersByTime(700));
    expect(layers()).toEqual(["A"]);
  });

  it("does not fade when the same book comes as a new object", () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={book("A")} />);
    expect(layers()).toEqual(["A"]);
  });

  it("uses the palette for a book without art", () => {
    render(<CoverBackdrop book={{ ...book("A"), coverUrl: null }} />);
    const layer = screen.getByTestId("backdrop-layer");
    expect(layer.querySelector("img")).toBeNull();
    expect(layer).toHaveStyle({ backgroundColor: coverPalette("A").background });
  });
});

describe("cover-surface tokens", () => {
  // White under the 70% scrim: the lightest a backdrop can get.
  const lightest = "#4d4d4d";
  const css = readFileSync("app/globals.css", "utf8");
  const block = /\.cover-surface \{([^}]*)\}/.exec(css)?.[1] ?? "";
  const token = (name: string) => new RegExp(`--${name}: ([^;]+);`).exec(block)?.[1] ?? `missing --${name}`;

  it.each(["foreground", "muted-foreground", "subtle-foreground", "primary", "primary-hover", "destructive", "warning"])(
    "%s text is readable over a white cover",
    (name) => expect(contrast(token(name), lightest)).toBeGreaterThanOrEqual(4.5),
  );

  it.each(["input", "ring"])("%s is visible over a white cover", (name) =>
    expect(contrast(token(name), lightest)).toBeGreaterThanOrEqual(3),
  );

  it.each([
    ["foreground", "muted"],
    ["muted-foreground", "muted"],
    ["secondary-foreground", "secondary"],
    ["accent-foreground", "accent"],
    ["primary-foreground", "primary"],
    ["primary-foreground", "primary-hover"],
    ["primary-foreground", "destructive"],
  ])("%s is readable on %s", (text, surface) =>
    expect(contrast(token(text), token(surface), lightest)).toBeGreaterThanOrEqual(4.5),
  );
});
