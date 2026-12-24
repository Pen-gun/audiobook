import type { BookDetail, ProgressRow } from "@/lib/api-types";
import { formatClock } from "@/lib/format";
import type { PlayerStatus } from "@/features/player/store";

export type PrimaryActionKind = "start" | "resume" | "again" | "pause" | "continue" | "premium" | "noAudio";

export type PrimaryAction = { kind: PrimaryActionKind; label: string };

/**
 * What the one big button says and does, from the book, this listener's progress and the player.
 * `progress` is `null` for no progress, a failed fetch, or a signed-out visitor.
 */
export function primaryActionState(input: {
  book: BookDetail;
  progress: ProgressRow | null;
  player: { bookId: string | null; status: PlayerStatus; autoplay?: boolean };
}): PrimaryAction {
  const { book, progress, player } = input;
  if (book.accessLevel === "PREMIUM") return { kind: "premium", label: "Not available yet" };
  if (book.chapters.length === 0) return { kind: "noAudio", label: "No audio yet" };

  const loaded = player.bookId === book.id;
  if (loaded && (player.status === "playing" || (player.status === "loading" && player.autoplay))) {
    return { kind: "pause", label: "Pause" };
  }
  // A finished book offers a fresh start even while it is still loaded.
  if (progress?.completedAt) return { kind: "again", label: "Listen again" };
  if (loaded && player.status !== "idle") return { kind: "continue", label: "Resume" };

  const chapter = progress ? book.chapters.find((c) => c.id === progress.chapterId) : undefined;
  // A chapter that no longer exists means a stale position.
  if (progress && chapter) {
    return { kind: "resume", label: `Resume · Ch. ${chapter.order}, ${formatClock(progress.positionSec)}` };
  }
  return { kind: "start", label: "Start listening" };
}
