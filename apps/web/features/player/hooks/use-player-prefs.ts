"use client";

import { useEffect, useRef } from "react";
import { useMe } from "@/features/access-control/api/use-me";
import { RATES } from "../constants";
import { usePlayer, type Rate } from "../store";

const VOLUME_KEY = "earmark.player.volume";
const rateKey = (userId: string) => `earmark.player.rate.${userId}`;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be full, blocked or unavailable; preferences are best effort.
  }
}

function parseRate(raw: string | null): Rate | null {
  const n = Number(raw);
  return raw !== null && (RATES as readonly number[]).includes(n) ? (n as Rate) : null;
}

/**
 * Restores and persists listener preferences: speed per user, volume globally.
 * Signed out, the speed stays at its default and is not persisted.
 */
export function usePlayerPrefs(): void {
  const me = useMe();
  const userId = me.data?.user.id;

  useEffect(() => {
    const raw = readStorage(VOLUME_KEY);
    const volume = raw === null ? NaN : Number(raw);
    if (Number.isFinite(volume)) usePlayer.getState().setVolume(volume);
    return usePlayer.subscribe((state, prev) => {
      if (state.volume !== prev.volume) writeStorage(VOLUME_KEY, String(state.volume));
    });
  }, []);

  const hadUser = useRef(false);

  useEffect(() => {
    if (!userId) {
      // Signing out drops the previous user's speed; the stored value stays for their next visit.
      if (hadUser.current) usePlayer.getState().setRate(1);
      hadUser.current = false;
      return;
    }
    hadUser.current = true;
    usePlayer.getState().setRate(parseRate(readStorage(rateKey(userId))) ?? 1);
    return usePlayer.subscribe((state, prev) => {
      if (state.rate !== prev.rate) writeStorage(rateKey(userId), String(state.rate));
    });
  }, [userId]);
}
