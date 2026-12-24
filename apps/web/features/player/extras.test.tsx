import { act, fireEvent, render as rtlRender, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookDetail } from "@/lib/api-types";
import { initialState, usePlayer } from "./store";
import { useMediaSession } from "./hooks/use-media-session";
import { usePlayerPrefs } from "./hooks/use-player-prefs";
import { usePlayerShortcuts } from "./hooks/use-player-shortcuts";
import { useSleepTimer } from "./hooks/use-sleep-timer";
import { SleepMenu } from "./components/sleep-menu";
import { SpeedMenu } from "./components/speed-menu";
import { ChaptersSheet } from "./components/chapters-sheet";
import { ExpandedPlayer } from "./components/expanded-player";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";

/** The bar renders mutations (bookmark), so it needs a QueryClientProvider like in the app. */
const render = (ui: ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    ),
  });

const me = vi.hoisted(() => ({ id: "u1" as string | null }));
vi.mock("@/features/access-control/api/use-me", () => ({
  useMe: () => ({ data: me.id ? { user: { id: me.id } } : null }),
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast }));

const book = {
  id: "b1",
  title: "The Count of Monte Cristo",
  authorName: "Alexandre Dumas",
  coverUrl: "https://example.test/cover.jpg",
  chapters: [
    { id: "c1", title: "Marseilles", order: 1, durationSec: 1930 },
    { id: "c2", title: "Father and Son", order: 2, durationSec: 2700 },
    { id: "c3", title: "The Plot", order: 3, durationSec: 1100 },
  ],
} as unknown as BookDetail;

function setDesktop() {
  window.matchMedia = ((query: string) => ({
    matches: query === "(min-width: 768px)",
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
    usePlayer.setState({ ...initialState, book, chapterIndex: 1, position: 100, duration: 2700, status: "playing", ...extra });
  });
}

function Harness() {
  usePlayerPrefs();
  useSleepTimer();
  usePlayerShortcuts();
  useMediaSession();
  return (
    <div>
      <SpeedMenu />
      <SleepMenu />
      <textarea data-testid="ta" />
      <button type="button">btn</button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  me.id = "u1";
  toast.mockClear();
  usePlayer.setState(initialState);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("preferences", () => {
  it("rate persists per user", () => {
    const a = render(<Harness />);
    open();
    act(() => s().setRate(1.5));
    expect(localStorage.getItem("earmark.player.rate.u1")).toBe("1.5");
    a.unmount();
    act(() => usePlayer.setState({ rate: 1 }));
    const b = render(<Harness />);
    expect(s().rate).toBe(1.5);
    b.unmount();
    me.id = "u2";
    render(<Harness />);
    expect(s().rate).toBe(1);
  });

  it("resets the rate to 1 on sign-out", () => {
    const r = render(<Harness />);
    act(() => s().setRate(1.5));
    me.id = null;
    r.rerender(<Harness />);
    expect(s().rate).toBe(1);
    expect(localStorage.getItem("earmark.player.rate.u1")).toBe("1.5");
  });

  it("does not persist the rate when signed out", () => {
    me.id = null;
    render(<Harness />);
    act(() => s().setRate(1.5));
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it("volume persists and is restored", () => {
    const a = render(<Harness />);
    act(() => s().setVolume(0.4));
    expect(localStorage.getItem("earmark.player.volume")).toBe("0.4");
    a.unmount();
    act(() => usePlayer.setState({ volume: 1 }));
    render(<Harness />);
    expect(s().volume).toBe(0.4);
  });

  it("storage errors are ignored", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    render(<Harness />);
    expect(() => act(() => s().setRate(1.5))).not.toThrow();
    expect(() => act(() => s().setVolume(0.2))).not.toThrow();
    expect(s().rate).toBe(1.5);
  });
});

describe("sleep timer", () => {
  it("sleep 15 pauses at time and toasts", () => {
    vi.useFakeTimers();
    render(<Harness />);
    open();
    act(() => s().setSleep(15));
    act(() => vi.advanceTimersByTime(14 * 60_000));
    expect(s().status).toBe("playing");
    act(() => vi.advanceTimersByTime(60_000 + 1000));
    expect(s().status).toBe("paused");
    expect(s().sleep).toEqual({ kind: "off" });
    expect(toast).toHaveBeenCalledWith("Paused by sleep timer.");
  });

  it("sleep off cancels", () => {
    vi.useFakeTimers();
    render(<Harness />);
    open();
    act(() => s().setSleep(15));
    act(() => s().setSleep("off"));
    act(() => vi.advanceTimersByTime(20 * 60_000));
    expect(s().status).toBe("playing");
    expect(toast).not.toHaveBeenCalled();
  });

  it("menu keeps showing the chosen preset as time passes", async () => {
    vi.useFakeTimers();
    render(<Harness />);
    open();
    act(() => s().setSleep(30));
    act(() => vi.advanceTimersByTime(16 * 60_000));
    fireEvent.keyDown(screen.getByRole("button", { name: "Sleep timer" }), { key: "Enter" });
    expect(screen.getByRole("menuitemradio", { name: "30 minutes" })).toHaveAttribute("aria-checked", "true");
  });

  it("menu shows the countdown", () => {
    vi.useFakeTimers();
    render(<Harness />);
    open();
    act(() => s().setSleep(15));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("button", { name: "Sleep timer" })).toHaveTextContent("14:59");
  });

  it("menus choose speed and sleep", async () => {
    render(<Harness />);
    open();
    const speed = screen.getByRole("button", { name: "Playback speed, 1.0×" });
    fireEvent.keyDown(speed, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "1.5×" }));
    expect(s().rate).toBe(1.5);
    await waitFor(() => expect(speed).toHaveFocus()); // closed: focus is back
    fireEvent.keyDown(screen.getByRole("button", { name: "Sleep timer" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "End of chapter" }));
    expect(s().sleep).toEqual({ kind: "chapterEnd" });
  });
});

describe("shortcuts", () => {
  const key = (k: string, init: KeyboardEventInit = {}, target: Element | Window = window) =>
    act(() => {
      fireEvent.keyDown(target, { key: k, ...init });
    });

  it("maps keys to actions", () => {
    render(<Harness />);
    open();
    key(" ");
    expect(s().status).toBe("paused");
    key("ArrowLeft");
    expect(s().position).toBe(85);
    key("ArrowRight");
    expect(s().position).toBe(115);
    key("]");
    expect(s().rate).toBe(1.25);
    key("[");
    expect(s().rate).toBe(1);
    key("ArrowRight", { shiftKey: true });
    expect(s().chapterIndex).toBe(2);
    open({ position: 0 });
    key("ArrowLeft", { shiftKey: true });
    expect(s().chapterIndex).toBe(0);
  });

  it("prevents default on Space", () => {
    render(<Harness />);
    open();
    const ev = new KeyboardEvent("keydown", { key: " ", cancelable: true, bubbles: true });
    act(() => {
      document.body.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
  });

  it("ignores keys in text fields", () => {
    render(<Harness />);
    open();
    key(" ", {}, screen.getByTestId("ta"));
    expect(s().status).toBe("playing");
  });

  it("does not hijack Space on a button", () => {
    render(<Harness />);
    open();
    key(" ", {}, screen.getByRole("button", { name: "btn" }));
    expect(s().status).toBe("playing");
  });

  it("ignores keys with a real Dialog open", () => {
    render(
      <>
        <Harness />
        <Dialog open>
          <DialogContent>
            <DialogTitle>Gate</DialogTitle>
            <DialogDescription>Sign up</DialogDescription>
          </DialogContent>
        </Dialog>
      </>,
    );
    open();
    key("ArrowRight");
    key(" ");
    expect(s().position).toBe(100);
    expect(s().status).toBe("playing");
  });

  it("keeps working with the expanded player open", () => {
    setDesktop();
    render(
      <>
        <Harness />
        <ExpandedPlayer onOpenChapters={() => {}} />
      </>,
    );
    open({ expanded: true });
    expect(screen.getByRole("dialog", { name: "Player" })).toBeInTheDocument();
    key(" ");
    expect(s().status).toBe("paused");
  });

  it("ignores keys with the chapters sheet open", () => {
    setDesktop();
    render(
      <>
        <Harness />
        <ChaptersSheet open onOpenChange={() => {}} />
      </>,
    );
    open();
    key("ArrowRight");
    expect(s().position).toBe(100);
  });

  it("ignores ctrl/meta/alt combos", () => {
    render(<Harness />);
    open();
    key("ArrowRight", { ctrlKey: true });
    key("ArrowRight", { metaKey: true });
    key("ArrowRight", { altKey: true });
    expect(s().position).toBe(100);
  });

  it("ignores keys when idle", () => {
    render(<Harness />);
    key("]");
    expect(s().rate).toBe(1);
  });
});

describe("media session", () => {
  it("wires metadata and handlers", () => {
    const handlers: Record<string, ((d?: unknown) => void) | null> = {};
    const mediaSession = {
      metadata: null as unknown,
      playbackState: "none",
      setActionHandler: vi.fn((a: string, h: ((d?: unknown) => void) | null) => {
        handlers[a] = h;
      }),
      setPositionState: vi.fn(),
    };
    Object.defineProperty(navigator, "mediaSession", { value: mediaSession, configurable: true });
    vi.stubGlobal(
      "MediaMetadata",
      class {
        constructor(init: Record<string, unknown>) {
          Object.assign(this, init);
        }
      },
    );
    const r = render(<Harness />);
    open();
    expect(mediaSession.metadata).toMatchObject({
      title: "Father and Son",
      artist: "Alexandre Dumas",
      album: "The Count of Monte Cristo",
    });
    expect(mediaSession.playbackState).toBe("playing");
    for (const a of ["play", "pause", "seekbackward", "seekforward", "previoustrack", "nexttrack", "seekto"]) {
      expect(handlers[a]).toBeTypeOf("function");
    }
    act(() => handlers.seekforward?.({}));
    expect(s().position).toBe(130);
    act(() => handlers.seekto?.({ seekTime: 500 }));
    expect(s().position).toBe(500);
    r.unmount();
    expect(handlers.seekforward).toBeNull();
    Reflect.deleteProperty(navigator, "mediaSession");
    vi.unstubAllGlobals();
  });
});
