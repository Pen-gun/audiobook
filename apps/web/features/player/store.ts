import { create } from "zustand";
import type { BookDetail, ChapterPublic } from "@audiobook/shared";
import { RATES } from "./constants";

export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "ended" | "error";
export type Rate = (typeof RATES)[number];
export type SleepOption = "off" | 15 | 30 | 45 | 60 | "chapterEnd";
export type SleepState =
  | { kind: "off" }
  | { kind: "timer"; endsAt: number; minutes: 15 | 30 | 45 | 60 }
  | { kind: "chapterEnd" };

/** Past this many seconds, "previous chapter" restarts the current chapter instead. */
const PREV_RESTART_THRESHOLD_SEC = 3;

export type PlayerState = {
  book: BookDetail | null;
  chapterIndex: number;
  position: number;
  duration: number;
  status: PlayerStatus;
  rate: Rate;
  volume: number;
  muted: boolean;
  sleep: SleepState;
  expanded: boolean;
  /** Intent to start playing once the stream is ready (set by play() while loading). */
  autoplay: boolean;
  /** The stream ran dry or its URL is being refreshed while `status` stays "playing". Read it through `isLoading`. */
  buffering: boolean;
};

export type PlayerActions = {
  load(book: BookDetail, start: { chapterId?: string; positionSec?: number }): void;
  setStatus(s: PlayerStatus): void;
  setPosition(sec: number): void;
  setDuration(sec: number): void;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(sec: number): void;
  skip(deltaSec: number): void;
  nextChapter(): void;
  prevChapter(): void;
  goToChapter(index: number, positionSec?: number): void;
  /** `playPressed`: Play was pressed at the end of the chapter, so an "End of chapter" sleep must not pause. */
  onChapterEnded(opts?: { playPressed?: boolean }): void;
  setRate(r: Rate): void;
  stepRate(dir: 1 | -1): void;
  setVolume(v: number): void;
  toggleMute(): void;
  setSleep(opt: SleepOption): void;
  setExpanded(b: boolean): void;
  close(): void;
};

export const initialState: PlayerState = {
  book: null,
  chapterIndex: 0,
  position: 0,
  duration: 0,
  status: "idle",
  rate: 1,
  volume: 1,
  muted: false,
  sleep: { kind: "off" },
  expanded: false,
  autoplay: false,
  buffering: false,
};

const isNonNegative = (n: number) => Number.isFinite(n) && n >= 0;

export function currentChapter(state: Pick<PlayerState, "book" | "chapterIndex">): ChapterPublic | null {
  return state.book?.chapters[state.chapterIndex] ?? null;
}

/** Whether the play button shows its spinner: a chapter is loading, or playback waits for data. */
export function isLoading(state: Pick<PlayerState, "status" | "buffering">): boolean {
  return state.status === "loading" || (state.status === "playing" && state.buffering);
}

/** Whether the listener wants sound: playing, or loading with playback to follow. The button then reads "Pause". */
export function wantsPlayback(state: Pick<PlayerState, "status" | "autoplay">): boolean {
  return state.status === "playing" || (state.status === "loading" && state.autoplay);
}

/** Media duration if known, else the chapter's stored duration, else 0 (unknown). */
export function effectiveDuration(state: Pick<PlayerState, "book" | "chapterIndex" | "duration">): number {
  if (state.duration > 0) return state.duration;
  return currentChapter(state)?.durationSec ?? 0;
}

/** Clamp to [0, duration]; when duration is unknown (0) only the lower bound applies. */
function clampPosition(state: PlayerState, sec: number): number {
  const lower = Math.max(0, sec);
  const dur = effectiveDuration(state);
  return dur > 0 ? Math.min(lower, dur) : lower;
}

/** A move inside the chapter. After the book ended it leaves "ended", so Play continues here instead of restarting. */
function moveTo(state: PlayerState, sec: number): Partial<PlayerState> {
  const position = clampPosition(state, sec);
  return state.status === "ended" && position !== state.position ? { position, status: "paused" } : { position };
}

export const usePlayer = create<PlayerState & PlayerActions>()((set, get) => ({
  ...initialState,

  load: (book, start) => {
    const found = start.chapterId ? book.chapters.findIndex((c) => c.id === start.chapterId) : -1;
    set({
      book,
      chapterIndex: Math.max(0, found),
      position: isNonNegative(start.positionSec ?? 0) ? (start.positionSec ?? 0) : 0,
      duration: 0,
      status: "loading",
      autoplay: false,
    });
  },

  setStatus: (status) => set({ status }),
  setPosition: (position) => {
    if (isNonNegative(position)) set({ position });
  },
  setDuration: (duration) => {
    if (isNonNegative(duration)) set({ duration });
  },

  play: () => {
    const s = get();
    if (!s.book) return;
    // Play on a finished book nobody has moved in restarts it from chapter 1.
    if (s.status === "ended") {
      set({ chapterIndex: 0, position: 0, duration: 0, status: "loading", autoplay: true });
      return;
    }
    // While loading (or retrying after an error) the engine starts playback when ready.
    if (s.status === "loading") {
      set({ autoplay: true });
      return;
    }
    if (s.status === "error") {
      set({ status: "loading", autoplay: true });
      return;
    }
    set({ status: "playing" });
  },
  pause: () => {
    const { book, status } = get();
    if (!book) return;
    // While loading, only drop the intent; the engine settles on "paused" when ready.
    set(status === "loading" ? { autoplay: false } : { status: "paused", autoplay: false });
  },
  toggle: () => {
    const s = get();
    if (wantsPlayback(s)) s.pause();
    else s.play();
  },

  seek: (sec) => set((s) => moveTo(s, sec)),
  skip: (delta) => set((s) => moveTo(s, s.position + delta)),

  goToChapter: (index, positionSec = 0) => {
    const { book } = get();
    if (!book || index < 0 || index >= book.chapters.length) return;
    set((s) => ({
      chapterIndex: index,
      position: isNonNegative(positionSec) ? positionSec : 0,
      duration: 0,
      status: "loading",
      autoplay: wantsPlayback(s),
    }));
  },
  nextChapter: () => {
    const { book, chapterIndex, goToChapter } = get();
    if (!book || chapterIndex >= book.chapters.length - 1) return;
    goToChapter(chapterIndex + 1);
  },
  // Convention: more than 3s into a chapter (or on chapter 1) restarts the
  // current chapter at 0:00; otherwise go to the previous chapter.
  prevChapter: () => {
    const { chapterIndex, position, goToChapter } = get();
    if (chapterIndex === 0 || position > PREV_RESTART_THRESHOLD_SEC) {
      set((s) => moveTo(s, 0));
      return;
    }
    goToChapter(chapterIndex - 1);
  },
  onChapterEnded: ({ playPressed = false } = {}) => {
    const { book, chapterIndex, sleep } = get();
    if (!book) return;
    const isLast = chapterIndex >= book.chapters.length - 1;
    if (isLast) {
      set((s) => ({
        status: "ended",
        autoplay: false,
        position: effectiveDuration(s),
        sleep: sleep.kind === "chapterEnd" ? { kind: "off" } : s.sleep,
      }));
      return;
    }
    if (sleep.kind === "chapterEnd" && !playPressed) {
      // Pause at the boundary: the next chapter loads ready at 0:00, so resuming continues the book.
      set({
        chapterIndex: chapterIndex + 1,
        position: 0,
        duration: 0,
        status: "loading",
        autoplay: false,
        sleep: { kind: "off" },
      });
      return;
    }
    // Playback continues into the next chapter.
    set({ chapterIndex: chapterIndex + 1, position: 0, duration: 0, status: "loading", autoplay: true });
  },

  setRate: (rate) => set({ rate }),
  stepRate: (dir) => {
    const i = RATES.indexOf(get().rate);
    const next = Math.min(RATES.length - 1, Math.max(0, i + dir));
    set({ rate: RATES[next] });
  },
  setVolume: (v) => {
    if (Number.isFinite(v)) set({ volume: Math.min(1, Math.max(0, v)) });
  },
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  setSleep: (opt) =>
    set({
      sleep:
        opt === "off"
          ? { kind: "off" }
          : opt === "chapterEnd"
            ? { kind: "chapterEnd" }
            : { kind: "timer", endsAt: Date.now() + opt * 60_000, minutes: opt },
    }),
  setExpanded: (expanded) => set({ expanded }),
  // Keeps listener preferences (rate, volume, muted); resets everything else.
  close: () => set((s) => ({ ...initialState, rate: s.rate, volume: s.volume, muted: s.muted })),
}));
