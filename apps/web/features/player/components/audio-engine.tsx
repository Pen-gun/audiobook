"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { meQueryFn } from "@/features/access-control/api/use-me";
import { useGate } from "@/features/auth/hooks/use-gate";
import { ApiError } from "@/lib/api-error";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { fetchStreamUrl } from "../api/use-stream-url";
import { EXPIRY_MARGIN_MS } from "../constants";
import { currentChapter, usePlayer, wantsPlayback } from "../store";

const MEDIA_ERR_NETWORK = 2;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;
/** Store position and element time further apart than this means the user sought. */
const SEEK_EPSILON_SEC = 0.75;
/** Playback this far past a failure means the refreshed stream works, so a later failure may refresh again. */
const RECOVERED_SEC = 1;
/** The element rounds the times it is given, so a seek to the end can read back slightly before it. */
const END_EPSILON_SEC = 0.05;

const PLAY_FAILED = "We couldn't play this chapter. Try again.";
const STREAM_MESSAGES: Record<string, string> = {
  PREMIUM_REQUIRED: "This book isn't available to stream yet.",
  BOOK_UNAVAILABLE: "This book is no longer available.",
  AUDIO_MISSING: "This chapter has no audio yet.",
  CHAPTER_NOT_FOUND: "This chapter has no audio yet.",
};

type Loaded = { chapterId: string; expiresAt: number | null };
type PlayerSnapshot = ReturnType<typeof usePlayer.getState>;

/** Owns the only `<audio>` element and keeps it in sync with `usePlayer`. */
export function AudioEngine() {
  const queryClient = useQueryClient();
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const store = usePlayer;

    /** Bumped on every load and on teardown, so stale async results can be dropped. */
    let requestId = 0;
    let loaded: Loaded | null = null;
    /**
     * Seconds to restore once metadata is available: set from the moment a load starts, so seeks made during
     * the load land here. Null once the element itself holds the position.
     */
    let pendingSeek: number | null = null;
    /**
     * Where the stream failed when the one automatic refresh was used; null while a refresh is available.
     * Loading metadata does not clear it: a broken file can load its metadata every time and still fail.
     */
    let failedAt: number | null = null;
    /** The listener asked for sound and none has come yet, as opposed to playback that is already running. */
    let playPressed = false;

    const applyPrefs = () => {
      const { rate, volume, muted } = store.getState();
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      audio.volume = volume;
      audio.muted = muted;
    };

    const fail = (message: string | null) => {
      if (message) toast.error(message);
      // Later events and seeks have no working source to act on; a retry starts from the store's position.
      loaded = null;
      pendingSeek = null;
      store.setState({ status: "error", autoplay: false, buffering: false });
    };

    const clearSource = () => {
      requestId++;
      loaded = null;
      pendingSeek = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };

    /** The store counts too: a seek too short to move the element leaves it just before the end. */
    const isAtEnd = () =>
      pendingSeek === null &&
      Number.isFinite(audio.duration) &&
      Math.max(audio.currentTime, store.getState().position) >= audio.duration - END_EPSILON_SEC;

    const startPlayback = () => {
      if (!audio.paused) return; // already started
      // A position is waiting for metadata: onLoadedMetadata restores it and then starts, so nothing plays from 0.
      if (pendingSeek !== null && pendingSeek > 0) return;
      const id = requestId;
      if (isAtEnd()) {
        // Nothing left to play: play() would restart the chapter from 0. Deferred, because this may run inside a
        // store update, and changing the store there would show the other subscribers the two changes in reverse.
        queueMicrotask(() => {
          if (id !== requestId || !wantsPlayback(store.getState())) return;
          if (isAtEnd()) store.getState().onChapterEnded({ playPressed });
          else startPlayback();
        });
        return;
      }
      void Promise.resolve(audio.play()).then(
        () => {
          if (id !== requestId) return;
          store.setState({ buffering: false });
          const s = store.getState();
          if (s.status !== "loading") return;
          if (s.autoplay) {
            s.setStatus("playing");
          } else {
            // The listener paused while play() was resolving.
            audio.pause();
            s.setStatus("paused");
          }
        },
        (err: unknown) => {
          if (id !== requestId) return;
          const name = err instanceof DOMException ? err.name : "";
          if (name === "AbortError") {
            // Paused before playback began. Our own pauses change the store first; this one came from outside.
            if (audio.paused && wantsPlayback(store.getState())) {
              store.setState({ status: "paused", autoplay: false });
            }
            return;
          }
          if (name === "NotAllowedError") {
            // Autoplay blocked by the browser: wait for a user gesture.
            store.setState({ status: "paused", autoplay: false });
            return;
          }
          // The element also fires `error` for this; whichever comes first handles it.
          if (name === "NotSupportedError") onMediaFailure(MEDIA_ERR_SRC_NOT_SUPPORTED);
          else fail(PLAY_FAILED);
        },
      );
    };

    const handleStreamError = async (error: unknown, id: number) => {
      const code = error instanceof ApiError ? error.code : undefined;
      // The session is gone. By status, because the API's 401 has no code.
      if (error instanceof ApiError && error.status === 401) {
        fail(null);
        useGate.getState().openSignup("play", window.location.pathname + window.location.search);
        return;
      }
      if (code === "EMAIL_NOT_VERIFIED") {
        let me = queryClient.getQueryData<Me | null>(qk.me);
        if (!me) {
          try {
            me = await queryClient.fetchQuery<Me | null>({ queryKey: qk.me, queryFn: meQueryFn });
          } catch {
            me = null;
          }
          // The player was closed or moved to another chapter while `me` was loading.
          if (id !== requestId) return;
        }
        if (!me) {
          fail(PLAY_FAILED);
          return;
        }
        fail(null);
        useGate.getState().openVerify(me.user.email);
        return;
      }
      fail((code && STREAM_MESSAGES[code]) ?? PLAY_FAILED);
    };

    /** Fetches a stream URL for the current chapter and points the element at it. */
    const loadChapter = async (restoreSec: number) => {
      const chapter = currentChapter(store.getState());
      if (!chapter) return;
      const id = ++requestId;
      loaded = null;
      pendingSeek = restoreSec;
      store.setState({ buffering: store.getState().status === "playing" });
      // Silence and detach the old source so it can't keep playing or fire events during the fetch.
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      try {
        const stream = await fetchStreamUrl(chapter.id);
        if (id !== requestId) return;
        loaded = {
          chapterId: chapter.id,
          expiresAt: stream.expiresAt ? Date.parse(stream.expiresAt) : null,
        };
        audio.src = stream.url;
        audio.load();
        applyPrefs();
        if (wantsPlayback(store.getState())) startPlayback();
      } catch (error) {
        if (id !== requestId) return;
        await handleStreamError(error, id);
      }
    };

    const isNearExpiry = () =>
      loaded !== null && loaded.expiresAt !== null && loaded.expiresAt - Date.now() <= EXPIRY_MARGIN_MS;

    // Chapter or book changes, and restarts from ended/error, all enter "loading".
    const onStoreChange = (state: PlayerSnapshot, prev: PlayerSnapshot) => {
      if (state.rate !== prev.rate || state.volume !== prev.volume || state.muted !== prev.muted) applyPrefs();
      if (!state.book) {
        if (prev.book) clearSource();
        return;
      }
      if (wantsPlayback(state) && !wantsPlayback(prev)) playPressed = true;
      const chapterChanged = state.book !== prev.book || state.chapterIndex !== prev.chapterIndex;
      const reentered = state.status === "loading" && prev.status !== "loading";
      if (state.status === "loading" && (chapterChanged || reentered)) {
        failedAt = null;
        void loadChapter(state.position);
        return;
      }

      if (state.position !== prev.position) {
        if (pendingSeek !== null) {
          failedAt = null;
          pendingSeek = state.position;
        } else if (loaded && Math.abs(state.position - audio.currentTime) > SEEK_EPSILON_SEC) {
          failedAt = null;
          if (isNearExpiry()) void loadChapter(state.position);
          else audio.currentTime = state.position;
        }
      }

      // Paused while play() waits for its first data: settle now, that promise may take a long time.
      const intentDropped = state.status === "loading" && prev.autoplay && !state.autoplay;
      if (intentDropped && loaded && pendingSeek === null) state.setStatus("paused");

      if (state.status !== prev.status) {
        if (state.status === "playing") {
          if (prev.status === "paused") failedAt = null;
          // Not paused: the element itself reported that it plays, so there is nothing to start.
          if (loaded && audio.paused) {
            if (isNearExpiry()) void loadChapter(audio.currentTime || state.position);
            else startPlayback();
          }
        } else if (state.status === "paused" || state.status === "ended" || state.status === "error") {
          audio.pause();
        }
      }
    };

    const onLoadedMetadata = () => {
      const s = store.getState();
      if (Number.isFinite(audio.duration)) s.setDuration(audio.duration);
      applyPrefs();
      if (pendingSeek !== null) {
        const restore = pendingSeek;
        pendingSeek = null;
        if (restore > 0) audio.currentTime = restore;
      }
      const now = store.getState();
      if (wantsPlayback(now)) startPlayback();
      else if (now.status === "loading") now.setStatus("paused");
    };

    const onTimeUpdate = () => {
      if (!loaded || pendingSeek !== null) return;
      if (failedAt !== null && audio.currentTime > failedAt + RECOVERED_SEC) failedAt = null;
      store.getState().setPosition(audio.currentTime);
    };

    /** The current source failed: refresh the URL once and resume in place, then give up. */
    const onMediaFailure = (code: number) => {
      if (!loaded) return;
      const retryable = code === MEDIA_ERR_NETWORK || code === MEDIA_ERR_SRC_NOT_SUPPORTED;
      if (retryable && failedAt === null) {
        failedAt = pendingSeek ?? (audio.currentTime || store.getState().position);
        void loadChapter(failedAt);
        return;
      }
      fail(PLAY_FAILED);
    };

    const onError = () => onMediaFailure(audio.error?.code ?? MEDIA_ERR_NETWORK);

    /**
     * Headphones unplugged, another app taking the audio focus, a browser media control. Our own pauses
     * never match: they change the status or drop `loaded` first. Nor do the element's own: at the end of
     * a chapter `ended` is set, and a failing source has `error` set and is handled by onError.
     */
    const onPause = () => {
      if (!loaded || !audio.paused || audio.ended || audio.error) return;
      if (store.getState().status === "playing") store.getState().pause();
    };

    const onWaiting = () => {
      if (loaded && store.getState().status === "playing") store.setState({ buffering: true });
    };

    const onPlaying = () => {
      if (!loaded || audio.paused) return;
      store.setState({ buffering: false });
      // Resumed from outside, for example after a phone call.
      if (store.getState().status === "paused") store.getState().setStatus("playing");
      playPressed = false;
    };

    const onEnded = () => {
      if (!loaded) return;
      store.getState().onChapterEnded();
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("error", onError);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    const unsubscribe = store.subscribe(onStoreChange);

    applyPrefs();
    const initial = store.getState();
    playPressed = wantsPlayback(initial);
    if (initial.book && initial.status === "loading") void loadChapter(initial.position);

    return () => {
      unsubscribe();
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      requestId++;
      audio.pause();
    };
  }, [queryClient]);

  return <audio ref={audioRef} preload="metadata" />;
}
