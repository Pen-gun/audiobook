"use client";

import { useState } from "react";
import { currentChapter, usePlayer } from "../store";

/**
 * Polite live region: "Now playing: {chapter title}" once per chapter change.
 * The chapter seen on mount (or after a different book loads) is recorded, never announced.
 */
export function PlayerAnnouncer() {
  const bookId = usePlayer((s) => s.book?.id ?? null);
  const chapter = usePlayer(currentChapter);
  const chapterId = chapter?.id ?? null;

  const [seen, setSeen] = useState({ bookId, chapterId });
  const [message, setMessage] = useState("");
  // Derive during render: announce only when the chapter changes inside the same book.
  if (seen.bookId !== bookId || seen.chapterId !== chapterId) {
    setSeen({ bookId, chapterId });
    setMessage(seen.bookId === bookId && chapter ? `Now playing: ${chapter.title}` : "");
  }

  return (
    <div role="status" aria-live="polite" className="sr-only">
      {message}
    </div>
  );
}
