import { act, fireEvent, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookDetail } from "@/lib/api-types";
import { closePlayer } from "../hooks/use-progress-sync";
import { initialState, usePlayer } from "../store";
import { PlayerHost } from "./player-host";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";

/** The bar renders mutations (bookmark), so it needs a QueryClientProvider like in the app. */
const render = (ui: ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    ),
  });

vi.mock("@/features/access-control/api/use-me", () => ({ useMe: () => ({ data: null }) }));
vi.mock("./audio-engine", () => ({ AudioEngine: () => null }));
vi.mock("../hooks/use-progress-sync", () => ({ useProgressSync: vi.fn(), closePlayer: vi.fn() }));

const book = {
  id: "b1",
  slug: "monte-cristo",
  title: "The Count of Monte Cristo",
  authorName: "Alexandre Dumas",
  coverUrl: null,
  chapters: [
    { id: "c1", title: "Marseilles", order: 1, durationSec: 1930 },
    { id: "c2", title: "Father and Son", order: 2, durationSec: 2700 },
    { id: "c3", title: "The Plot", order: 3, durationSec: 1100 },
  ],
} as unknown as BookDetail;

function setDesktop(desktop: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: desktop && query === "(min-width: 768px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const s = () => usePlayer.getState();
function open(extra: Partial<ReturnType<typeof s>> = {}) {
  act(() => {
    usePlayer.setState({
      ...initialState,
      book,
      chapterIndex: 1,
      position: 724,
      duration: 2700,
      status: "paused",
      ...extra,
    });
  });
}

beforeEach(() => {
  usePlayer.setState(initialState);
  setDesktop(true);
  document.body.style.removeProperty("--player-h");
  vi.mocked(closePlayer).mockClear();
});

describe("player UI", () => {
  it("is hidden when idle", () => {
    const { container } = render(<PlayerHost />);
    expect(container).toBeEmptyDOMElement();
    expect(document.body.style.getPropertyValue("--player-h")).toBe("0px");
  });

  it("sets --player-h by breakpoint when visible", () => {
    render(<PlayerHost />);
    open();
    expect(document.body.style.getPropertyValue("--player-h")).toBe("80px");
  });

  it("resets --player-h when the host unmounts", () => {
    const { unmount } = render(<PlayerHost />);
    open();
    unmount();
    expect(document.body.style.getPropertyValue("--player-h")).toBe("0px");
  });

  it.each([true, false])("the expanded player can close the player (desktop: %s)", (desktop) => {
    setDesktop(desktop);
    render(<PlayerHost />);
    open({ expanded: true });
    const dialog = screen.getByRole("dialog", { name: "Player" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close player" }));
    expect(closePlayer).toHaveBeenCalledTimes(1);
  });

  it("shows title, chapter line and times", () => {
    render(<PlayerHost />);
    open();
    expect(screen.getByText("The Count of Monte Cristo", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Ch. 2 · Alexandre Dumas")).toBeInTheDocument();
    expect(screen.getByText("12:04")).toBeInTheDocument();
    expect(screen.getByText("45:00")).toBeInTheDocument();
  });

  it("controls have names", () => {
    render(<PlayerHost />);
    open({ chapterIndex: 0, position: 0 });
    expect(screen.getByRole("button", { name: "Back 15 seconds" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Forward 30 seconds" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Previous chapter" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next chapter" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Close player" }));
    expect(closePlayer).toHaveBeenCalledTimes(1);
  });

  it("seek slider valuetext", () => {
    render(<PlayerHost />);
    open();
    const seek = screen.getByRole("slider", { name: "Seek" });
    expect(seek).toHaveAttribute("aria-valuetext", "12 minutes 4 seconds of 45 minutes");
  });

  it("chapters sheet marks current and jumps", () => {
    render(<PlayerHost />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Chapters" }));
    const dialog = screen.getByRole("dialog", { name: "Chapters" });
    expect(within(dialog).getByRole("button", { name: /Father and Son/ })).toHaveAttribute("aria-current", "true");
    expect(within(dialog).getByRole("button", { name: /Marseilles/ })).not.toHaveAttribute("aria-current");
    fireEvent.click(within(dialog).getByRole("button", { name: /The Plot/ }));
    expect(s().chapterIndex).toBe(2);
  });

  it("chapters sheet closes when a row is picked", () => {
    render(<PlayerHost />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Chapters" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Chapters" })).getByRole("button", { name: /The Plot/ }));
    expect(screen.queryByRole("dialog", { name: "Chapters" })).not.toBeInTheDocument();
  });

  it("previous chapter on chapter 1 restarts it and is disabled only at the very start", () => {
    render(<PlayerHost />);
    open({ chapterIndex: 0, position: 30 });
    const prev = screen.getByRole("button", { name: "Previous chapter" });
    expect(prev).toBeEnabled();
    fireEvent.click(prev);
    expect(s().position).toBe(0);
    expect(s().chapterIndex).toBe(0);
    expect(screen.getByRole("button", { name: "Previous chapter" })).toBeDisabled();
  });

  it("seek drag value resets when the chapter changes", () => {
    render(<PlayerHost />);
    open();
    const thumb = screen.getByRole("slider", { name: "Seek" });
    const root = thumb.closest("[data-slot=slider]") as HTMLElement;
    root.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 10, height: 10, x: 0, y: 0, toJSON: () => ({}) });
    root.setPointerCapture = () => {};
    root.hasPointerCapture = () => true;
    fireEvent.pointerDown(root, { clientX: 10, clientY: 5, pointerId: 1, button: 0 });
    expect(thumb).toHaveAttribute("aria-valuenow", "270");
    act(() => s().goToChapter(2, 50));
    act(() => s().setDuration(1100));
    expect(screen.getByRole("slider", { name: "Seek" })).toHaveAttribute("aria-valuenow", "50");
  });

  it("seek drag value resets when the slider becomes disabled", () => {
    render(<PlayerHost />);
    open();
    const thumb = screen.getByRole("slider", { name: "Seek" });
    const root = thumb.closest("[data-slot=slider]") as HTMLElement;
    root.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 10, height: 10, x: 0, y: 0, toJSON: () => ({}) });
    root.setPointerCapture = () => {};
    root.hasPointerCapture = () => true;
    fireEvent.pointerDown(root, { clientX: 10, clientY: 5, pointerId: 1, button: 0 });
    expect(thumb).toHaveAttribute("aria-valuenow", "270");
    act(() => s().setStatus("loading"));
    act(() => s().setStatus("paused"));
    expect(screen.getByRole("slider", { name: "Seek" })).toHaveAttribute("aria-valuenow", "724");
  });

  it("seeking to the end of the slider reaches the end of a file with a fractional length", () => {
    render(<PlayerHost />);
    open({ duration: 60.4, position: 10 });
    const seek = screen.getByRole("slider", { name: "Seek" });
    fireEvent.keyDown(seek, { key: "End" });
    expect(s().position).toBe(60.4);
    fireEvent.keyDown(seek, { key: "ArrowLeft" });
    expect(s().position).toBe(59);
  });

  it("announces chapter change once, not on load", () => {
    render(<PlayerHost />);
    open();
    const region = screen.getByRole("status");
    expect(region).toHaveTextContent("");
    act(() => s().goToChapter(2));
    expect(region).toHaveTextContent("Now playing: The Plot");
    act(() => s().setPosition(5));
    expect(screen.getAllByText("Now playing: The Plot")).toHaveLength(1);
  });

  it("phone shows the mini bar and expands to a dialog named Player", () => {
    setDesktop(false);
    render(<PlayerHost />);
    open();
    expect(document.body.style.getPropertyValue("--player-h")).toBe("64px");
    expect(screen.queryByRole("button", { name: "Back 15 seconds" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open player" }));
    const dialog = screen.getByRole("dialog", { name: "Player" });
    expect(within(dialog).getByText("−32:56")).toBeInTheDocument();
  });

  it("error state offers retry", () => {
    render(<PlayerHost />);
    open({ status: "error" });
    fireEvent.click(screen.getByText("Couldn't play · Try again"));
    expect(s().status).toBe("loading");
  });

  it.each([true, false])("buffering shows the spinner and can be paused (desktop: %s)", (desktop) => {
    setDesktop(desktop);
    render(<PlayerHost />);
    open({ status: "playing", buffering: true });
    const button = screen.getByRole("button", { name: "Pause" });
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(s().status).toBe("paused");
    expect(screen.getByRole("button", { name: "Play" })).not.toHaveAttribute("aria-busy");
  });

  it("the seek slider stays usable while buffering", () => {
    render(<PlayerHost />);
    open({ status: "playing", buffering: true });
    expect(screen.getByRole("slider", { name: "Seek" })).not.toHaveAttribute("data-disabled");
  });

  it("unknown duration shows a placeholder and disables seek", () => {
    render(<PlayerHost />);
    open({
      duration: 0,
      book: { ...book, chapters: book.chapters.map((c) => ({ ...c, durationSec: 0 })) } as unknown as BookDetail,
    });
    expect(screen.getAllByText("--:--").length).toBeGreaterThan(0);
    expect(screen.getByRole("slider", { name: "Seek" })).toHaveAttribute("data-disabled");
  });
});

describe.each([true, false])("full player (desktop: %s)", (desktop) => {
  beforeEach(() => setDesktop(desktop));

  function openFull(extra: Parameters<typeof open>[0] = {}) {
    render(<PlayerHost />);
    open({ expanded: true, ...extra });
    return screen.getByRole("dialog", { name: "Player" });
  }

  it("fills the screen on the cover's colour", () => {
    const dialog = openFull();
    expect(dialog).toHaveClass("cover-surface", "h-dvh", "w-full");
    expect(dialog.className).not.toContain("w-[420px]");
    expect(within(dialog).getByTestId("backdrop-layer")).toBeInTheDocument();
  });

  it("the Chapters button names the current chapter and opens the list above the player", () => {
    const button = within(openFull()).getByRole("button", { name: /Chapters/ });
    expect(within(button).getByText("Chapters")).toBeInTheDocument();
    expect(within(button).getByText("2. Father and Son")).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Chapters" })).toBeInTheDocument();
    expect(s().expanded).toBe(true);
  });

  it("the cover knows whether the book plays", () => {
    const cover = within(openFull({ status: "playing" })).getByTestId("player-cover");
    expect(cover).toHaveAttribute("data-playing", "true");
    act(() => s().pause());
    expect(cover).toHaveAttribute("data-playing", "false");
  });

  it("a failed chapter can be retried", () => {
    const dialog = openFull({ status: "error" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Couldn't play · Try again" }));
    expect(s()).toMatchObject({ status: "loading", autoplay: true });
    expect(within(dialog).queryByText("Couldn't play · Try again")).not.toBeInTheDocument();
  });

  it("a 200-character title is cut after three lines and may break anywhere", () => {
    const title = "x".repeat(200);
    const dialog = openFull({ book: { ...book, title } });
    expect(within(dialog).getByRole("heading", { name: title })).toHaveClass("line-clamp-3", "break-words");
  });

  it("closing returns focus to the button that opened it, and so does the Chapters list", async () => {
    render(<PlayerHost />);
    open();
    const opener = screen.getByRole("button", { name: "Open player" });
    opener.focus();
    fireEvent.click(opener);
    const chapters = within(screen.getByRole("dialog", { name: "Player" })).getByRole("button", { name: /Chapters/ });
    chapters.focus();
    fireEvent.click(chapters);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(chapters).toHaveFocus());
    fireEvent.keyDown(chapters, { key: "Escape" });
    await waitFor(() => expect(opener).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
