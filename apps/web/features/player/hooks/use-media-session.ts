"use client";

import { useEffect, useRef } from "react";
import { SKIP_BACK, SKIP_FWD } from "../constants";
import { currentChapter, effectiveDuration, usePlayer } from "../store";

const supported = () => typeof navigator !== "undefined" && "mediaSession" in navigator;

/** OS media keys and lock-screen controls via the Media Session API. */
export function useMediaSession(): void {
  const active = usePlayer((s) => s.book !== null && s.status !== "idle");
  const book = usePlayer((s) => s.book);
  const chapterTitle = usePlayer((s) => currentChapter(s)?.title);
  const status = usePlayer((s) => s.status);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => effectiveDuration(s));
  const rate = usePlayer((s) => s.rate);
  const lastPositionUpdate = useRef(0);

  useEffect(() => {
    if (!supported() || !active || !book || typeof MediaMetadata === "undefined") return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: chapterTitle ?? book.title,
      artist: book.authorName,
      album: book.title,
      ...(book.coverUrl ? { artwork: [{ src: book.coverUrl }] } : {}),
    });
    return () => {
      navigator.mediaSession.metadata = null;
    };
  }, [active, book, chapterTitle]);

  useEffect(() => {
    if (!supported() || !active) return;
    const session = navigator.mediaSession;
    const p = () => usePlayer.getState();
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => p().play()],
      ["pause", () => p().pause()],
      ["seekbackward", () => p().skip(-SKIP_BACK)],
      ["seekforward", () => p().skip(SKIP_FWD)],
      ["previoustrack", () => p().prevChapter()],
      ["nexttrack", () => p().nextChapter()],
      ["seekto", (d) => {
        if (typeof d.seekTime === "number") p().seek(d.seekTime);
      }],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Unsupported action in this browser.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Ignore.
        }
      }
    };
  }, [active]);

  useEffect(() => {
    if (!supported()) return;
    navigator.mediaSession.playbackState = !active ? "none" : status === "playing" ? "playing" : "paused";
  }, [active, status]);

  // Throttled to once per second.
  useEffect(() => {
    if (!supported() || !active || duration <= 0) return;
    const now = Date.now();
    if (now - lastPositionUpdate.current < 1000) return;
    lastPositionUpdate.current = now;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        position: Math.min(position, duration),
        playbackRate: rate,
      });
    } catch {
      // Invalid state (e.g. NaN) is ignored.
    }
  }, [active, position, duration, rate]);
}
