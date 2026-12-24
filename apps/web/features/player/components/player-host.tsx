"use client";

import { useEffect, useState } from "react";
import { useMediaQuery } from "@/lib/use-media-query";
import { useMediaSession } from "../hooks/use-media-session";
import { usePlayerPrefs } from "../hooks/use-player-prefs";
import { usePlayerShortcuts } from "../hooks/use-player-shortcuts";
import { useProgressSync } from "../hooks/use-progress-sync";
import { useSleepTimer } from "../hooks/use-sleep-timer";
import { usePlayer } from "../store";
import { AudioEngine } from "./audio-engine";
import { ChaptersSheet } from "./chapters-sheet";
import { ExpandedPlayer } from "./expanded-player";
import { MiniPlayer } from "./mini-player";
import { PlayerAnnouncer } from "./player-announcer";
import { PlayerBar } from "./player-bar";

export function PlayerHost() {
  useProgressSync();
  usePlayerPrefs();
  useSleepTimer();
  usePlayerShortcuts();
  useMediaSession();
  const visible = usePlayer((s) => s.book !== null && s.status !== "idle");
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [chaptersOpen, setChaptersOpen] = useState(false);

  // Body padding (see app/layout.tsx) reads this so page content clears the fixed bar.
  useEffect(() => {
    document.body.style.setProperty("--player-h", visible ? (isDesktop ? "80px" : "64px") : "0px");
    // Layouts without a player (admin, auth) share this body.
    return () => document.body.style.setProperty("--player-h", "0px");
  }, [visible, isDesktop]);

  return (
    <>
      <AudioEngine />
      {visible ? (
        <>
          {isDesktop ? (
            <PlayerBar onOpenChapters={() => setChaptersOpen(true)} />
          ) : (
            <MiniPlayer />
          )}
          <ExpandedPlayer onOpenChapters={() => setChaptersOpen(true)} />
          <ChaptersSheet open={chaptersOpen} onOpenChange={setChaptersOpen} />
          <PlayerAnnouncer />
        </>
      ) : null}
    </>
  );
}
