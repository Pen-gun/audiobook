"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { usePlayer } from "../store";

/** Remaining ms of a running sleep timer, refreshed every second; null when no timer runs. */
export function useSleepRemaining(): number | null {
  const sleep = usePlayer((s) => s.sleep);
  const endsAt = sleep.kind === "timer" ? sleep.endsAt : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    // Tick on the next macrotask boundary too, so a fresh timer never shows a stale clock.
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [endsAt]);

  return endsAt === null ? null : Math.max(0, endsAt - now);
}

/**
 * Pauses playback when the sleep timer runs out. A manual pause does not stop the timer.
 * Mount once (PlayerHost); menus read the countdown with `useSleepRemaining`.
 */
export function useSleepTimer(): { remainingMs: number | null } {
  const remainingMs = useSleepRemaining();

  useEffect(() => {
    if (remainingMs === null || remainingMs > 0) return;
    const { status, autoplay, pause, setSleep } = usePlayer.getState();
    const wasPlaying = status === "playing" || (status === "loading" && autoplay);
    setSleep("off");
    if (!wasPlaying) return;
    pause();
    toast("Paused by sleep timer.");
  }, [remainingMs]);

  return { remainingMs };
}
