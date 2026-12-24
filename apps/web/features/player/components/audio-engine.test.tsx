import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { delay, http } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookDetail } from "@/lib/api-types";
import { useGate } from "@/features/auth/hooks/use-gate";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { initialState, isLoading, usePlayer } from "../store";
import { AudioEngine } from "./audio-engine";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();
const load = vi.fn();
vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause);
vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(load);

const book = {
  id: "b1",
  slug: "b1",
  title: "Book",
  chapters: [1, 2, 3].map((n) => ({ id: `c${n}`, title: `Ch ${n}`, order: n, durationSec: 100 })),
} as unknown as BookDetail;

const s = () => usePlayer.getState();
const audioEl = () => document.querySelector("audio") as HTMLAudioElement;

/** Counts requests per chapter and answers with `https://cdn/<id>.mp3`. */
function stream(opts: { expiresAt?: string | null; delays?: Record<string, number> } = {}) {
  const calls: string[] = [];
  let n = 0;
  server.use(
    http.get(`${API}/chapters/:id/stream`, async ({ params }) => {
      const id = String(params.id);
      calls.push(id);
      n++;
      const wait = opts.delays?.[id];
      if (wait) await delay(wait);
      return ok({ url: `https://cdn/${id}-${n}.mp3`, expiresAt: opts.expiresAt ?? null });
    }),
  );
  return calls;
}

function renderEngine() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AudioEngine />
    </QueryClientProvider>,
  );
  return qc;
}

const metadata = () => act(() => void audioEl().dispatchEvent(new Event("loadedmetadata")));
const mediaError = (code: number) => {
  Object.defineProperty(audioEl(), "error", { configurable: true, value: { code } });
  act(() => void audioEl().dispatchEvent(new Event("error")));
};

beforeEach(() => {
  usePlayer.setState(initialState);
  useGate.setState({ state: { open: false } });
  play.mockReset();
  play.mockImplementation(() => Promise.resolve());
  pause.mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("AudioEngine", () => {
  it("sets src from stream url and plays", async () => {
    const calls = stream();
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/c1-1.mp3"));
    expect(calls).toEqual(["c1"]);
    expect(play).toHaveBeenCalled();
    await waitFor(() => expect(s().status).toBe("playing"));
  });

  it("settles on paused when loaded without autoplay", async () => {
    stream();
    renderEngine();
    act(() => s().load(book, {}));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    metadata();
    expect(s().status).toBe("paused");
    expect(play).not.toHaveBeenCalled();
  });

  it("refreshes url near expiry and restores time", async () => {
    const calls = stream({ expiresAt: new Date(Date.now() + 30_000).toISOString() });
    renderEngine();
    act(() => s().load(book, { positionSec: 100 }));
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/c1-1.mp3"));
    metadata();
    expect(audioEl().currentTime).toBe(100);
    expect(s().status).toBe("paused");

    act(() => s().play());
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/c1-2.mp3"));
    expect(calls).toHaveLength(2);
    // A fresh element starts at 0; the restore must happen on metadata, and play only after it.
    audioEl().currentTime = 0;
    expect(play).not.toHaveBeenCalled();
    metadata();
    expect(audioEl().currentTime).toBe(100);
    expect(play).toHaveBeenCalled();
  });

  it("does not refetch when the url is far from expiry", async () => {
    const calls = stream({ expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() });
    renderEngine();
    act(() => s().load(book, {}));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    metadata();
    act(() => s().play());
    expect(calls).toHaveLength(1);
    expect(play).toHaveBeenCalled();
  });

  it("one retry on media error", async () => {
    const calls = stream();
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/c1-1.mp3"));
    mediaError(2);
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/c1-2.mp3"));
    mediaError(2);
    expect(calls).toHaveLength(2);
    expect(s().status).toBe("error");
    expect(toast.error).toHaveBeenCalledWith("We couldn't play this chapter. Try again.");
  });

  it("ignores stale stream responses", async () => {
    stream({ delays: { c2: 150 } });
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => s().nextChapter());
    act(() => s().nextChapter());
    expect(s().chapterIndex).toBe(2);
    await waitFor(() => expect(audioEl().src).toContain("c3"));
    await new Promise((r) => setTimeout(r, 250));
    expect(audioEl().src).toContain("c3");
  });

  it.each([
    ["PREMIUM_REQUIRED", 403, "This book isn't available to stream yet."],
    ["BOOK_UNAVAILABLE", 404, "This book is no longer available."],
    ["AUDIO_MISSING", 404, "This chapter has no audio yet."],
    ["CHAPTER_NOT_FOUND", 404, "This chapter has no audio yet."],
  ])("maps %s to toast", async (code, status, copy) => {
    server.use(http.get(`${API}/chapters/:id/stream`, () => fail(status, "nope", code)));
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(s().status).toBe("error"));
    expect(toast.error).toHaveBeenCalledWith(copy);
  });

  it("EMAIL_NOT_VERIFIED opens verify dialog", async () => {
    server.use(http.get(`${API}/chapters/:id/stream`, () => fail(403, "verify", "EMAIL_NOT_VERIFIED")));
    const qc = renderEngine();
    qc.setQueryData(qk.me, { user: { id: "u1", email: "ann@example.com", emailVerified: false } });
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(useGate.getState().state).toEqual({ open: true, kind: "verify", email: "ann@example.com" }));
    expect(toast.error).not.toHaveBeenCalled();
    expect(s().status).toBe("error");
  });

  it("UNAUTHENTICATED opens the sign-up gate for play", async () => {
    server.use(http.get(`${API}/chapters/:id/stream`, () => fail(401, "no", "UNAUTHENTICATED")));
    window.history.pushState({}, "", "/books/x?a=1");
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() =>
      expect(useGate.getState().state).toEqual({ open: true, kind: "signup", reason: "play", returnTo: "/books/x?a=1" }),
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("ended event advances chapter", async () => {
    stream();
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => void audioEl().dispatchEvent(new Event("ended")));
    expect(s().chapterIndex).toBe(1);
    await waitFor(() => expect(audioEl().src).toContain("c2"));
    expect(s().autoplay).toBe(true);
  });

  it("writes position on timeupdate and duration on loadedmetadata", async () => {
    stream();
    renderEngine();
    act(() => s().load(book, {}));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    Object.defineProperty(audioEl(), "duration", { configurable: true, value: 321 });
    metadata();
    expect(s().duration).toBe(321);
    Object.defineProperty(audioEl(), "duration", { configurable: true, value: Number.NaN });
    metadata();
    expect(s().duration).toBe(321);
    audioEl().currentTime = 12;
    act(() => void audioEl().dispatchEvent(new Event("timeupdate")));
    expect(s().position).toBe(12);
  });

  it("applies rate, volume and muted to the element", () => {
    renderEngine();
    act(() => {
      s().setRate(1.5);
      s().setVolume(0.3);
      s().toggleMute();
    });
    expect(audioEl().playbackRate).toBe(1.5);
    expect(audioEl().volume).toBe(0.3);
    expect(audioEl().muted).toBe(true);
  });

  it("autoplay blocked sets paused, not error", async () => {
    stream();
    play.mockImplementationOnce(() => Promise.reject(new DOMException("blocked", "NotAllowedError")));
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(s().status).toBe("paused"));
    expect(s().autoplay).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("play after error retries the fetch", async () => {
    let attempt = 0;
    server.use(
      http.get(`${API}/chapters/:id/stream`, () =>
        ++attempt === 1 ? fail(404, "x", "AUDIO_MISSING") : ok({ url: "https://cdn/ok.mp3", expiresAt: null }),
      ),
    );
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(s().status).toBe("error"));
    act(() => s().play());
    await waitFor(() => expect(audioEl().src).toBe("https://cdn/ok.mp3"));
    expect(attempt).toBe(2);
  });

  it("close clears the source", async () => {
    stream();
    renderEngine();
    act(() => s().load(book, {}));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => s().close());
    expect(audioEl().getAttribute("src")).toBeNull();
  });

  it("ended during the next chapter's fetch does not advance again", async () => {
    stream({ delays: { c2: 150 } });
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => s().nextChapter());
    act(() => void audioEl().dispatchEvent(new Event("ended")));
    expect(s().chapterIndex).toBe(1);
    await waitFor(() => expect(audioEl().src).toContain("c2"));
  });

  it("pauses and detaches the old src on a chapter change before the fetch resolves", async () => {
    stream({ delays: { c2: 150 } });
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    pause.mockClear();
    act(() => s().nextChapter());
    expect(pause).toHaveBeenCalled();
    expect(audioEl().getAttribute("src")).toBeNull();
    await waitFor(() => expect(audioEl().src).toContain("c2"));
  });

  it("an old-src error during loading does not consume the new chapter's retry", async () => {
    const calls = stream({ delays: { c2: 100 } });
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => s().nextChapter());
    mediaError(2);
    await waitFor(() => expect(audioEl().src).toContain("c2"));
    expect(calls).toEqual(["c1", "c2"]);
    mediaError(2);
    await waitFor(() => expect(calls).toEqual(["c1", "c2", "c2"]));
    expect(s().status).not.toBe("error");
  });

  it("a pause pressed while play() is resolving is honoured", async () => {
    stream();
    let resolvePlay: () => void = () => {};
    play.mockImplementationOnce(() => new Promise<void>((r) => (resolvePlay = r)));
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(play).toHaveBeenCalled());
    pause.mockClear();
    act(() => s().pause());
    await act(async () => resolvePlay());
    expect(s().status).toBe("paused");
    expect(pause).toHaveBeenCalled();
  });

  it("EMAIL_NOT_VERIFIED without a known email fails with the generic message", async () => {
    server.use(
      http.get(`${API}/chapters/:id/stream`, () => fail(403, "verify", "EMAIL_NOT_VERIFIED")),
      http.get(`${API}/me`, () => fail(401, "no", "UNAUTHENTICATED")),
    );
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await waitFor(() => expect(s().status).toBe("error"));
    expect(toast.error).toHaveBeenCalledWith("We couldn't play this chapter. Try again.");
    expect(useGate.getState().state.open).toBe(false);
  });

  it("play pressed after the fetch but before metadata starts playback on metadata", async () => {
    stream();
    renderEngine();
    act(() => s().load(book, {}));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    act(() => s().play());
    expect(play).not.toHaveBeenCalled();
    metadata();
    expect(play).toHaveBeenCalled();
    await waitFor(() => expect(s().status).toBe("playing"));
  });

  describe("automatic refresh after a media error", () => {
    const fire = (type: string) => act(() => void audioEl().dispatchEvent(new Event(type)));
    /** Plays c1 and fails once at 10 s, so the one automatic refresh is used and restored. */
    async function failOnceAt10(calls: string[]) {
      renderEngine();
      act(() => {
        s().load(book, {});
        s().play();
      });
      await waitFor(() => expect(audioEl().src).toContain("c1-1"));
      metadata();
      await waitFor(() => expect(s().status).toBe("playing"));
      audioEl().currentTime = 10;
      fire("timeupdate");
      mediaError(2);
      await waitFor(() => expect(audioEl().src).toContain("c1-2"));
      metadata();
      expect(audioEl().currentTime).toBe(10);
      expect(calls).toHaveLength(2);
    }

    it("a stream that fails again after loading metadata ends in the error state", async () => {
      const calls = stream();
      await failOnceAt10(calls);
      fire("timeupdate"); // still at the failure point
      mediaError(2);
      await new Promise((r) => setTimeout(r, 30));
      expect(calls).toHaveLength(2);
      expect(s().status).toBe("error");
      expect(toast.error).toHaveBeenCalledTimes(1);
    });

    it("is available again once playback has moved past the failure point", async () => {
      const calls = stream();
      await failOnceAt10(calls);
      audioEl().currentTime = 12;
      fire("timeupdate");
      mediaError(2);
      await waitFor(() => expect(calls).toHaveLength(3));
      expect(s().status).toBe("playing");
    });

    it.each([
      ["a seek", () => s().seek(50)],
      ["pressing play again", () => (s().pause(), s().play())],
    ])("is available again after %s", async (_name, action) => {
      const calls = stream();
      await failOnceAt10(calls);
      act(() => void action());
      mediaError(2);
      await waitFor(() => expect(calls).toHaveLength(3));
      expect(s().status).toBe("playing");
    });

    it("an unsupported source reported by both play() and the error event is refreshed once, then fails once", async () => {
      const calls = stream();
      play.mockImplementation(() => Promise.reject(new DOMException("no source", "NotSupportedError")));
      renderEngine();
      act(() => {
        s().load(book, {});
        s().play();
      });
      await waitFor(() => expect(calls).toHaveLength(2));
      await waitFor(() => expect(s().status).toBe("error"));
      mediaError(4);
      await new Promise((r) => setTimeout(r, 30));
      expect(calls).toHaveLength(2);
      expect(toast.error).toHaveBeenCalledTimes(1);
    });
  });

  describe("what the element reports", () => {
    const fire = (type: string) => act(() => void audioEl().dispatchEvent(new Event(type)));
    /** jsdom never plays, so `paused` and `ended` are set by hand. */
    function element(state: { paused: boolean; ended?: boolean }) {
      Object.defineProperty(audioEl(), "paused", { configurable: true, value: state.paused });
      Object.defineProperty(audioEl(), "ended", { configurable: true, value: state.ended ?? false });
    }
    async function playing() {
      const calls = stream({ delays: { c2: 50 } });
      renderEngine();
      act(() => {
        s().load(book, {});
        s().play();
      });
      await waitFor(() => expect(audioEl().src).toContain("c1"));
      metadata();
      await waitFor(() => expect(s().status).toBe("playing"));
      element({ paused: false });
      return calls;
    }

    it("a pause from outside (headphones, another app) pauses the store", async () => {
      await playing();
      element({ paused: true });
      fire("pause");
      expect(s().status).toBe("paused");
    });

    it("the element's own pause at the end of a chapter does not", async () => {
      await playing();
      element({ paused: true, ended: true });
      fire("pause");
      expect(s().status).toBe("playing");
      fire("ended");
      expect(s().chapterIndex).toBe(1);
      expect(s().autoplay).toBe(true);
    });

    it("the engine's pause for a chapter switch does not", async () => {
      await playing();
      play.mockImplementation(() => new Promise(() => {})); // c2 has not started when the late event arrives
      act(() => s().nextChapter());
      element({ paused: true });
      fire("pause");
      expect(s()).toMatchObject({ status: "loading", autoplay: true });
      await waitFor(() => expect(audioEl().src).toContain("c2"));
      fire("pause"); // delivered late, after the new source is set
      expect(s()).toMatchObject({ status: "loading", autoplay: true });
    });

    it("the engine's pause for a refresh does not, and the refresh shows as buffering", async () => {
      const calls = await playing();
      mediaError(2);
      element({ paused: true });
      fire("pause");
      expect(s()).toMatchObject({ status: "playing", buffering: true });
      await waitFor(() => expect(calls).toHaveLength(2));
      await waitFor(() => expect(audioEl().src).toContain("c1-2"));
      metadata();
      await waitFor(() => expect(s().buffering).toBe(false));
      expect(s().status).toBe("playing");
    });

    it("a resume from outside sets the store to playing without starting again", async () => {
      await playing();
      act(() => s().pause());
      play.mockClear();
      element({ paused: false });
      fire("playing");
      expect(s().status).toBe("playing");
      expect(play).not.toHaveBeenCalled();
    });

    it("waiting shows buffering, playing clears it, and a pause still works in between", async () => {
      await playing();
      fire("waiting");
      expect(s()).toMatchObject({ status: "playing", buffering: true });
      fire("playing");
      expect(s().buffering).toBe(false);
      fire("waiting");
      act(() => s().pause());
      expect(s().status).toBe("paused");
      expect(isLoading(s())).toBe(false);
    });

    it("a pause pressed while the first data is still missing settles on paused at once", async () => {
      stream();
      play.mockImplementation(() => new Promise(() => {})); // not enough data to begin
      renderEngine();
      act(() => {
        s().load(book, {});
        s().play();
      });
      await waitFor(() => expect(audioEl().src).toContain("c1"));
      metadata();
      expect(s()).toMatchObject({ status: "loading", autoplay: true });
      pause.mockClear();
      act(() => s().pause());
      expect(s().status).toBe("paused");
      expect(pause).toHaveBeenCalled();
    });

    it("a pause from outside before playback began settles on paused instead of loading forever", async () => {
      stream();
      play.mockImplementationOnce(() => Promise.reject(new DOMException("interrupted", "AbortError")));
      renderEngine();
      act(() => {
        s().load(book, {});
        s().play();
      });
      await waitFor(() => expect(s().status).toBe("paused"));
      expect(s().autoplay).toBe(false);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  it("a seek made while the stream URL is loading is applied, and nothing plays before it", async () => {
    stream({ delays: { c1: 60 } });
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    act(() => s().skip(30));
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    expect(play).not.toHaveBeenCalled();
    metadata();
    expect(audioEl().currentTime).toBe(30);
    expect(s().position).toBe(30);
    expect(play).toHaveBeenCalled();
  });

  it("restores a non-zero position before playing when play was pressed during the load", async () => {
    stream({ delays: { c1: 60 } });
    const startedAt: number[] = [];
    play.mockImplementation(() => {
      startedAt.push(audioEl().currentTime);
      return Promise.resolve();
    });
    renderEngine();
    act(() => s().load(book, { positionSec: 40 }));
    act(() => s().play());
    await waitFor(() => expect(audioEl().src).toContain("c1"));
    metadata();
    await waitFor(() => expect(s().status).toBe("playing"));
    play.mockImplementation(() => Promise.resolve());
    expect(startedAt[0]).toBe(40);
    expect(new Set(startedAt)).toEqual(new Set([40]));
  });

  it("pause then play during a refresh still waits for the position", async () => {
    const calls = stream({ delays: { c1: 30 } });
    renderEngine();
    act(() => {
      s().load(book, { positionSec: 40 });
      s().play();
    });
    await waitFor(() => expect(audioEl().src).toContain("c1-1"));
    metadata();
    await waitFor(() => expect(s().status).toBe("playing"));
    mediaError(2);
    await waitFor(() => expect(calls).toHaveLength(2));
    await waitFor(() => expect(audioEl().src).toContain("c1-2"));
    play.mockClear();
    act(() => s().pause());
    act(() => s().play());
    expect(play).not.toHaveBeenCalled();
    metadata();
    expect(audioEl().currentTime).toBe(40);
    expect(play).toHaveBeenCalled();
  });

  it("the verify dialog does not open after close() during the me fetch", async () => {
    server.use(
      http.get(`${API}/chapters/:id/stream`, () => fail(403, "verify", "EMAIL_NOT_VERIFIED")),
      http.get(`${API}/me`, async () => {
        await delay(100);
        return ok({ user: { id: "u1", email: "ann@example.com", emailVerified: false } });
      }),
    );
    renderEngine();
    act(() => {
      s().load(book, {});
      s().play();
    });
    await new Promise((r) => setTimeout(r, 40));
    act(() => s().close());
    await new Promise((r) => setTimeout(r, 200));
    expect(useGate.getState().state.open).toBe(false);
    expect(s().status).toBe("idle");
  });
});
