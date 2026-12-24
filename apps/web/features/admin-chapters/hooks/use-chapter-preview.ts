"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { refreshAfterError } from "@/features/admin-books/api/book-cache";
import { ApiError } from "@/lib/api-error";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

const CANNOT_PLAY = "We couldn't play this chapter. Try again.";

function messageFor(err: unknown): string {
  if (!(err instanceof ApiError)) return CANNOT_PLAY; // the browser refused the audio
  return err.code === "AUDIO_MISSING" ? "No audio file for this chapter." : err.message;
}

/**
 * Plays one chapter at a time from the admin stream, which also serves drafts. It has its own audio element and
 * touches neither the listener's player nor their progress. Leaving the page stops it, and so does the chapter
 * leaving `chapters`.
 */
export function useChapterPreview(chapters: readonly { id: string }[]) {
  const qc = useQueryClient();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  // Counts starts and stops: a URL or a play() that answers for an older one is ignored.
  const run = useRef(0);

  const silence = useCallback(() => {
    run.current += 1;
    if (!audio.current) return;
    audio.current.pause();
    audio.current.removeAttribute("src");
    audio.current.load(); // drops the download too
  }, []);
  useEffect(() => silence, [silence]);

  const stop = useCallback(() => {
    silence();
    setPlayingId(null);
  }, [silence]);

  const gone = playingId !== null && !chapters.some((c) => c.id === playingId);
  useEffect(() => {
    if (gone) silence();
  }, [gone, silence]);

  const toggle = useCallback(
    async (id: string) => {
      const wasPlaying = playingId === id;
      stop();
      setError(null);
      if (wasPlaying) return;
      const mine = run.current;
      const failed = (err: unknown) => {
        if (run.current !== mine) return;
        stop();
        refreshAfterError(qc, err);
        setError({ id, message: messageFor(err) });
      };
      setPlayingId(id);
      try {
        const { url } = await unwrap(client.api.admin.chapters[":id"].stream.$get({ param: { id } }));
        if (run.current !== mine) return;
        // A new element each time, so an event of the last one cannot be taken for this one's.
        const el = new Audio();
        audio.current = el;
        el.addEventListener("ended", () => (run.current === mine ? stop() : undefined));
        el.addEventListener("error", failed);
        el.src = url;
        await el.play();
      } catch (err) {
        failed(err);
      }
    },
    [playingId, qc, stop],
  );

  return { playingId: gone ? null : playingId, error, toggle, stop };
}
