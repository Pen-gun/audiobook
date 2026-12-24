import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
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

const topLayer = () => screen.getAllByTestId("backdrop-layer").at(-1)!;
/** The top layer's image loads or fails. next/image reports a load only after a promise, hence the async act. */
const finish = (event: "load" | "error") =>
  act(async () => void fireEvent[event](topLayer().querySelector("img")!));

describe("CoverBackdrop", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is decorative and lets clicks through", () => {
    const { container } = render(<CoverBackdrop book={book("A")} />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).toHaveClass("absolute", "inset-0", "pointer-events-none");
    expect(container.querySelector("img")).toHaveAttribute("sizes", "64px");
  });

  it("ends on the last book after quick changes, with no stuck layers", async () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    expect(layers()).toEqual(["A"]);
    rerender(<CoverBackdrop book={book("B")} />);
    expect(layers()).toEqual(["A", "B"]);
    await finish("load");
    act(() => void vi.advanceTimersByTime(100));
    rerender(<CoverBackdrop book={book("C")} />);
    expect(layers()).toEqual(["B", "C"]);
    await finish("load");
    act(() => void vi.advanceTimersByTime(550));
    expect(layers()).toEqual(["B", "C"]); // still fading
    act(() => void vi.advanceTimersByTime(150));
    expect(layers()).toEqual(["C"]);
  });

  it("skips a book whose image never loaded before the next change", async () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={book("B")} />);
    rerender(<CoverBackdrop book={book("C")} />);
    expect(layers()).toEqual(["A", "C"]);
    await finish("load");
    act(() => void vi.advanceTimersByTime(700));
    expect(layers()).toEqual(["C"]);
  });

  it("goes back to the first book when the change is undone mid-fade", async () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={book("B")} />);
    await finish("load");
    rerender(<CoverBackdrop book={book("A")} />);
    expect(layers()).toEqual(["B", "A"]);
    await finish("load");
    act(() => void vi.advanceTimersByTime(700));
    expect(layers()).toEqual(["A"]);
  });

  it.each(["load", "error"] as const)("keeps the old cover until a slow image ends with %s", async (event) => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={book("B")} />);
    act(() => void vi.advanceTimersByTime(5000));
    expect(layers()).toEqual(["A", "B"]);
    expect(topLayer()).toHaveClass("opacity-0");
    await finish(event);
    expect(topLayer()).toHaveClass("animate-in");
    expect(topLayer()).not.toHaveClass("opacity-0");
    act(() => void vi.advanceTimersByTime(700));
    expect(layers()).toEqual(["B"]);
  });

  it("fades straight to a book without art, which has nothing to load", () => {
    const { rerender } = render(<CoverBackdrop book={book("A")} />);
    rerender(<CoverBackdrop book={{ ...book("B"), coverUrl: null }} />);
    expect(topLayer()).toHaveClass("animate-in");
    act(() => void vi.advanceTimersByTime(700));
    expect(screen.getAllByTestId("backdrop-layer")).toHaveLength(1);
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
    expect(within(layer).getByTestId("backdrop-palette")).toHaveStyle({ backgroundColor: coverPalette("A").background });
  });
});

describe("cover-surface tokens", () => {
  // The lightest a backdrop may get. e2e/design.spec.ts measures the real one.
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
    ["subtle-foreground", "muted"],
    ["subtle-foreground", "secondary"],
    ["secondary-foreground", "secondary"],
    ["accent-foreground", "accent"],
    ["primary-foreground", "primary"],
    ["primary-foreground", "primary-hover"],
    ["primary-foreground", "destructive"],
  ])("%s is readable on %s", (text, surface) =>
    expect(contrast(token(text), token(surface), lightest)).toBeGreaterThanOrEqual(4.5),
  );
});
