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
import { usePlayBook } from "../api/use-play-book";
import { resetProgressSync, useProgressSync } from "../hooks/use-progress-sync";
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

  it("an expired session opens the sign-up gate for play", async () => {
    // What the API answers without a session: a 401 with no code.
    server.use(http.get(`${API}/chapters/:id/stream`, () => fail(401, "Unauthorized")));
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

  describe("Play at the end of a chapter", () => {
    let puts: { chapterId: string; positionSec: number }[];
    let el: { time: number; duration: number; paused: boolean };

    /** As in PlayerHost: the engine subscribes to the store before the progress sync does. */
    function Host() {
      useProgressSync();
      ({ playBook } = usePlayBook());
      return <AudioEngine />;
    }
    let playBook: ReturnType<typeof usePlayBook>["playBook"];

    /** A 60 s file: like a real element, seeks clamp to its length and a new source starts at 0. */
    function mount(expiresAt: string | null = null) {
      const calls = stream({ expiresAt });
      server.use(
        http.put(`${API}/progress/:bookId`, async ({ request }) => {
          puts.push((await request.json()) as never);
          return ok({ progress: {} });
        }),
      );
      const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
      qc.setQueryData(qk.me, { user: { id: "u1", email: "ann@example.com", emailVerified: true } });
      render(
        <QueryClientProvider client={qc}>
          <Host />
        </QueryClientProvider>,
      );
      Object.defineProperties(audioEl(), {
        currentTime: {
          configurable: true,
          get: () => el.time,
          set: (t: number) => (el.time = Math.min(t, Number.isNaN(el.duration) ? t : el.duration)),
        },
        duration: { configurable: true, get: () => el.duration },
        paused: { configurable: true, get: () => el.paused },
      });
      return calls;
    }
    const ready = async (src: string, duration = 60) => {
      await waitFor(() => expect(audioEl().src).toContain(src));
      el.duration = duration;
      metadata();
    };
    /** Paused in `chapterId` at `positionSec`. */
    async function pausedAt(chapterId: string, positionSec: number, duration = 60) {
      mount();
      act(() => s().load(book, { chapterId, positionSec }));
      await ready(chapterId, duration);
      expect(s()).toMatchObject({ status: "paused", position: positionSec });
    }
    const fire = (type: string) => act(() => void audioEl().dispatchEvent(new Event(type)));
    async function expectPlaying(id: string) {
      await ready(id);
      await waitFor(() => expect(s().status).toBe("playing"));
      expect(book.chapters[s().chapterIndex]!.id).toBe(id);
    }

    beforeEach(() => {
      resetProgressSync();
      puts = [];
      el = { time: 0, duration: Number.NaN, paused: true };
      load.mockImplementation(() => void Object.assign(el, { time: 0, duration: Number.NaN, paused: true }));
      pause.mockImplementation(() => void (el.paused = true));
      play.mockImplementation(() => {
        el.paused = false;
        return Promise.resolve();
      });
      return () => {
        load.mockReset();
        pause.mockReset();
      };
    });

    it("after a skip to the end moves on to the next chapter", async () => {
      await pausedAt("c1", 46);
      act(() => s().skip(30));
      expect(s().position).toBe(60);
      act(() => s().play());
      await expectPlaying("c2");
      await waitFor(() => expect(puts).toEqual([{ chapterId: "c2", positionSec: 0 }]));
    });

    it("on the last chapter finishes the book and saves its end", async () => {
      await pausedAt("c3", 46);
      let seen = s();
      const off = usePlayer.subscribe((next) => (seen = next));
      act(() => {
        s().skip(30);
        s().play();
      });
      await waitFor(() => expect(s()).toMatchObject({ status: "ended", chapterIndex: 2, position: 60 }));
      off();
      expect(seen).toBe(s()); // subscribers see the changes in order, so none is left thinking it plays
      expect(play).not.toHaveBeenCalled();
      await waitFor(() => expect(puts).toEqual([{ chapterId: "c3", positionSec: 60 }]));
    });

    it("after the book finished: Back 15, Forward 30, Play finishes it again instead of restarting", async () => {
      await pausedAt("c3", 58);
      act(() => s().play());
      await waitFor(() => expect(s().status).toBe("playing"));
      Object.assign(el, { time: 60, paused: true });
      fire("ended");
      expect(s().status).toBe("ended");
      act(() => s().skip(-15));
      act(() => s().skip(30));
      expect(s()).toMatchObject({ status: "paused", position: 60 });
      act(() => s().play());
      await waitFor(() => expect(s()).toMatchObject({ status: "ended", chapterIndex: 2, position: 60 }));
      await waitFor(() => expect(puts).toHaveLength(2));
      expect(puts).toEqual(puts.map(() => ({ chapterId: "c3", positionSec: 60 })));
    });

    it("a bookmark at the very end of the finished book finishes it again instead of restarting", async () => {
      await pausedAt("c3", 60);
      act(() => s().play());
      await waitFor(() => expect(s().status).toBe("ended"));
      await waitFor(() => expect(puts).toHaveLength(1));
      await act(() => playBook(book, { chapterId: "c3", positionSec: 60 }));
      await waitFor(() => expect(puts).toHaveLength(2));
      expect(s()).toMatchObject({ status: "ended", chapterIndex: 2, position: 60 });
      expect(puts[1]).toEqual({ chapterId: "c3", positionSec: 60 });
      expect(play).not.toHaveBeenCalled();
    });

    it.each([
      ["the element rounds its time down", 46, 60.0000004, () => (s().skip(30), (el.time = 60))],
      ["the skip was too short to move the element", 59.5, 60, () => s().skip(30)],
    ])("still counts as the end when %s", async (_name, from, duration, move) => {
      await pausedAt("c1", from, duration);
      act(() => void move());
      act(() => s().play());
      await expectPlaying("c2");
    });

    it("a position just before the end plays", async () => {
      await pausedAt("c1", 59);
      act(() => s().play());
      await waitFor(() => expect(s().status).toBe("playing"));
      expect(s().chapterIndex).toBe(0);
    });

    it("a skip to the end while the chapter loads moves on once it is ready", async () => {
      mount();
      act(() => {
        s().load(book, { positionSec: 80 });
        s().play();
      });
      act(() => s().skip(30));
      expect(s().position).toBe(100); // the stored length; the file is shorter
      await ready("c1");
      await expectPlaying("c2");
      expect(puts.filter((p) => p.chapterId === "c1")).toEqual([]);
    });

    it("a book opened at the end of a chapter continues with the next", async () => {
      mount();
      act(() => {
        s().load(book, { chapterId: "c2", positionSec: 60 });
        s().play();
      });
      await ready("c2");
      await expectPlaying("c3");
    });

    it("a book opened at the end of its last chapter is finished, and that is saved", async () => {
      mount();
      act(() => {
        s().load(book, { chapterId: "c3", positionSec: 60 });
        s().play();
      });
      await ready("c3");
      await waitFor(() => expect(s()).toMatchObject({ status: "ended", position: 60 }));
      await waitFor(() => expect(puts).toEqual([{ chapterId: "c3", positionSec: 60 }]));
    });

    it("an armed End of chapter sleep does not hold the next chapter back", async () => {
      await pausedAt("c1", 46);
      act(() => s().setSleep("chapterEnd"));
      act(() => s().skip(30));
      act(() => s().play());
      await expectPlaying("c2");
      expect(s().sleep).toEqual({ kind: "chapterEnd" }); // still armed, now for this chapter
    });

    it("the sleep still fires when playback itself reaches the end, also through a refreshed URL", async () => {
      const calls = mount(new Date(Date.now() + 30_000).toISOString());
      act(() => {
        s().load(book, {});
        s().play();
      });
      await ready("c1");
      await waitFor(() => expect(s().status).toBe("playing"));
      fire("playing");
      act(() => s().setSleep("chapterEnd"));
      act(() => s().seek(100)); // near expiry, so this fetches a new URL first; no new press
      await waitFor(() => expect(calls).toHaveLength(2));
      await ready("c1-2");
      await ready("c2");
      expect(s()).toMatchObject({ status: "paused", chapterIndex: 1, sleep: { kind: "off" } });
    });
  });
});
