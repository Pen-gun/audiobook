"use client";

import { MutationObserver, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { onIdentityChange } from "@/features/access-control/api/apply-identity";
import { ApiError } from "@/lib/api-error";
import { keepalivePut } from "@/lib/keepalive";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { SYNC_MS } from "../constants";
import { cancelPlayRequest } from "../play-request";
import { currentChapter, effectiveDuration, usePlayer } from "../store";

export type SaveReason = "interval" | "pause" | "seek" | "chapter" | "close" | "pagehide" | "ended";

/** A position jump bigger than this (same chapter) is a seek, not playback drift. */
const SEEK_JUMP_SEC = 2;
const SEEK_DEBOUNCE_MS = 1000;
/** Reasons after which the home / progress lists are refreshed. */
const INVALIDATING: ReadonlySet<SaveReason> = new Set(["pause", "chapter", "close", "ended"]);

let queryClient: QueryClient | null = null;
/** Books whose PUT returned BOOK_UNAVAILABLE: no more syncing for them. */
const unavailable = new Set<string>();
/** Debounce timer for the post-seek save. Module-level so a book switch or close can cancel it. */
let seekTimer: ReturnType<typeof setTimeout> | undefined;

/** Saves in flight, so signing out can wait for them. */
const saving = new Set<Promise<void>>();
/** While true nothing is saved: the session is being signed out. */
let held = false;
const HOLD_WAIT_MS = 3000;

/** Cancels a pending debounced seek save (it would otherwise fire for whatever is loaded next). */
export function cancelPendingSeek(): void {
  clearTimeout(seekTimer);
  seekTimer = undefined;
}

/** An explicit play of a book that stopped syncing as unavailable: try syncing it again. */
export function clearUnavailable(bookId: string): void {
  unavailable.delete(bookId);
}

onIdentityChange(({ signedInElsewhere }) => {
  unavailable.clear();
  cancelPendingSeek();
  if (!signedInElsewhere) cancelPlayRequest({ userChanged: true });
  held = false;
  // No save here: the session that could save is already gone. Sign-out saves first (holdProgressSync).
  usePlayer.getState().close();
});

/** Test helper: forget the registered client and unavailable books. */
export function resetProgressSync() {
  queryClient = null;
  unavailable.clear();
  held = false;
  cancelPendingSeek();
  clearTimeout(unmountClose);
  unmountClose = undefined;
}

/** Saves the current position now. Safe to call anywhere; a no-op when nothing is loaded. */
export function saveProgressNow(reason: SaveReason): void {
  const state = usePlayer.getState();
  const chapter = currentChapter(state);
  const book = state.book;
  if (!book || !chapter || state.status === "idle" || held || unavailable.has(book.id)) return;

  const bookId = book.id;
  const body = {
    chapterId: chapter.id,
    positionSec: Math.floor(reason === "ended" ? effectiveDuration(state) : state.position),
  };

  if (reason === "pagehide") {
    keepalivePut(`/api/progress/${bookId}`, body);
    return;
  }
  const qc = queryClient;
  if (!qc) return;

  const save = new MutationObserver(qc, {
    mutationKey: ["progress"], // a 401 here must not end the session on its own, see checkSession
    mutationFn: () =>
      unwrap(client.api.progress[":bookId"].$put({ param: { bookId }, json: body })),
    // Progress errors are silent (see the MutationCache handler in lib/query-client.tsx).
    meta: { toast: false },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "BOOK_UNAVAILABLE") unavailable.add(bookId);
    },
    onSuccess: () => {
      if (!INVALIDATING.has(reason)) return;
      void qc.invalidateQueries({ queryKey: qk.progress.book(bookId) });
      void qc.invalidateQueries({ queryKey: qk.home });
      void qc.invalidateQueries({ queryKey: qk.progress.list("in_progress") });
      // The library's In progress and Finished shelves read the same progress.
      void qc.invalidateQueries({ queryKey: ["library"] });
      if (reason === "ended") void qc.invalidateQueries({ queryKey: qk.progress.list("finished") });
    },
  })
    .mutate()
    .then(
      () => {},
      () => {},
    );
  saving.add(save);
  void save.then(() => saving.delete(save));
}

/**
 * For sign-out: saves the current position, waits for every save in flight (3 s at most, so a hanging
 * request cannot block signing out), then holds back further saves, which would fail with a 401.
 * Call the returned function if the sign-out fails.
 */
export async function holdProgressSync(): Promise<() => void> {
  cancelPendingSeek();
  saveProgressNow("interval"); // not "close": nothing should refetch lists for a user who is leaving
  held = true;
  await Promise.race([Promise.all(saving), new Promise((resolve) => setTimeout(resolve, HOLD_WAIT_MS))]);
  return () => {
    held = false;
  };
}

/** Use instead of `usePlayer.getState().close()` from the UI: saves first, then resets the store. */
export function closePlayer(): void {
  saveProgressNow("close");
  cancelPendingSeek();
  cancelPlayRequest();
  usePlayer.getState().close();
}

/** Pending close after PlayerHost unmounts. Cancelled if the host re-mounts first. */
let unmountClose: ReturnType<typeof setTimeout> | undefined;

/** Mount once (in PlayerHost). Syncs listening progress to the API. */
export function useProgressSync(): void {
  const qc = useQueryClient();

  useEffect(() => {
    // An effect re-run (StrictMode, Fast Refresh) cleans up and sets up in the same tick:
    // cancel the close that cleanup scheduled so a loaded player survives it.
    clearTimeout(unmountClose);
    unmountClose = undefined;
    queryClient = qc;
    let interval: ReturnType<typeof setInterval> | undefined;

    const stopInterval = () => {
      if (interval !== undefined) clearInterval(interval);
      interval = undefined;
    };

    const unsubscribe = usePlayer.subscribe((next, prev) => {
      const sameBook = !!next.book && next.book.id === prev.book?.id;

      if (next.status === "playing" && interval === undefined) {
        interval = setInterval(() => saveProgressNow("interval"), SYNC_MS);
      } else if (next.status !== "playing") {
        stopInterval();
      }

      // These two save the new place at once, so a seek save still waiting has nothing to add.
      if (sameBook && next.chapterIndex !== prev.chapterIndex) {
        cancelPendingSeek();
        saveProgressNow("chapter");
        return;
      }
      if (!sameBook) return;
      if (prev.status === "playing" && next.status === "paused") saveProgressNow("pause");
      // Also straight from "loading": a book opened at its very end finishes without playing.
      else if (prev.status !== "ended" && next.status === "ended") {
        cancelPendingSeek();
        saveProgressNow("ended");
      } else if (
        // A seek keeps the status, except on a finished book: that one becomes paused.
        (next.status === prev.status || (prev.status === "ended" && next.status === "paused")) &&
        Math.abs(next.position - prev.position) > SEEK_JUMP_SEC
      ) {
        cancelPendingSeek();
        seekTimer = setTimeout(() => saveProgressNow("seek"), SEEK_DEBOUNCE_MS);
      }
    });

    if (usePlayer.getState().status === "playing") {
      interval = setInterval(() => saveProgressNow("interval"), SYNC_MS);
    }

    const onPageHide = () => saveProgressNow("pagehide");
    window.addEventListener("pagehide", onPageHide);

    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", onPageHide);
      cancelPendingSeek();
      stopInterval();
      // The host is leaving (e.g. navigating from (main) to (admin)) and takes the audio engine with
      // it: save and reset instead of leaving a "playing" store with no engine, and drop a Play press that
      // would still load one. Deferred one tick so a re-run of this effect can cancel it; `closePlayer` is
      // the only save, so there is no double save.
      unmountClose = setTimeout(() => {
        unmountClose = undefined;
        cancelPlayRequest();
        if (usePlayer.getState().status === "idle") return;
        const previous = queryClient;
        queryClient = qc; // saveProgressNow needs the client the cleanup just released
        closePlayer();
        queryClient = previous;
      }, 0);
      if (queryClient === qc) queryClient = null;
    };
  }, [qc]);
}
