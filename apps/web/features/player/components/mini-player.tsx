"use client";

import { PlayButton } from "@/components/book/play-button";
import { usePlayer, effectiveDuration } from "../store";
import { BookTitle, ChapterLine, PlayerCover } from "./player-controls";

/** Phone mini-bar (below md): 64px. Tapping anything but the play button opens the expanded player. */
export function MiniPlayer() {
  const status = usePlayer((s) => s.status);
  const autoplay = usePlayer((s) => s.autoplay);
  const percent = usePlayer((s) => {
    const d = effectiveDuration(s);
    return d > 0 ? Math.min(100, Math.max(0, (s.position / d) * 100)) : 0;
  });
  const { toggle, setExpanded } = usePlayer.getState();

  return (
    <div
      role="region"
      aria-label="Audio player"
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center gap-3 border-t bg-card pr-3"
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-input">
        <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <button
        type="button"
        aria-label="Open player"
        aria-haspopup="dialog"
        onClick={() => setExpanded(true)}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 self-stretch pl-3 text-left"
      >
        <PlayerCover className="size-12" />
        <span className="block min-w-0">
          <BookTitle as="span" />
          <ChapterLine as="span" retry={false} />
        </span>
      </button>
      <PlayButton
        size="md"
        playing={status === "playing" || (status === "loading" && autoplay)}
        loading={status === "loading"}
        label="Play"
        onClick={toggle}
      />
    </div>
  );
}
