"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark as BookmarkIcon } from "lucide-react";
import { useRef, useState } from "react";
import { useRequireListener } from "@/features/auth/hooks/use-gate";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type { Bookmark } from "@/lib/api-types";
import { formatClock } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { currentChapter, usePlayer } from "../store";

const NOTE_MAX = 500;

type Added = { id: string; bookId: string; positionSec: number };

/** Bookmarks the current position straight away, then offers an optional note. */
export function BookmarkButton() {
  const queryClient = useQueryClient();
  const hasChapter = usePlayer((s) => currentChapter(s) !== null);
  const [added, setAdded] = useState<Added | null>(null);
  const [note, setNote] = useState("");
  const requireListener = useRequireListener();
  const buttonRef = useRef<HTMLButtonElement>(null);
  /** Covers the wait for requireListener, before the mutation is pending. */
  const checking = useRef(false);

  const add = useMutation({
    mutationFn: async (): Promise<Added> => {
      const state = usePlayer.getState();
      const chapter = currentChapter(state);
      if (!state.book || !chapter) throw new Error("Nothing is playing");
      const positionSec = Math.floor(state.position);
      const res = await unwrap<{ bookmark: Bookmark }>(
        client.api.bookmarks.$post({ json: { bookId: state.book.id, chapterId: chapter.id, positionSec } }),
      );
      return { id: res.bookmark.id, bookId: state.book.id, positionSec };
    },
    onSuccess: (bookmark) => {
      setNote("");
      setAdded(bookmark);
      void queryClient.invalidateQueries({ queryKey: qk.bookmarks(bookmark.bookId) });
    },
  });

  const saveNote = useMutation({
    mutationFn: (target: Added) =>
      unwrap(client.api.bookmarks[":id"].$patch({ param: { id: target.id }, json: { note } })),
    onSuccess: (_data, target) => {
      void queryClient.invalidateQueries({ queryKey: qk.bookmarks(target.bookId) });
      setAdded(null);
    },
  });

  return (
    <Popover open={added !== null} onOpenChange={(open) => !open && setAdded(null)}>
      <PopoverAnchor asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-md"
          aria-label="Add bookmark"
          disabled={!hasChapter || add.isPending}
          ref={buttonRef}
          onClick={async () => {
            if (checking.current) return;
            checking.current = true;
            try {
              if (await requireListener("bookmark")) add.mutate();
            } finally {
              checking.current = false;
            }
          }}
        >
          <BookmarkIcon aria-hidden />
        </Button>
      </PopoverAnchor>
      <PopoverContent
        align="end"
        className="w-72"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          buttonRef.current?.focus();
        }}
      >
        {added && (
          <div className="flex flex-col gap-3">
            <p className="text-small font-medium">Bookmark added at {formatClock(added.positionSec)}</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bookmark-note" className="text-small">
                Note (optional)
              </label>
              <Textarea
                id="bookmark-note"
                value={note}
                maxLength={NOTE_MAX}
                aria-describedby="bookmark-note-count"
                onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
              />
              <p id="bookmark-note-count" className="text-right text-caption tabular-nums text-muted-foreground">
                {note.length}/{NOTE_MAX}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAdded(null)}>
                Done
              </Button>
              <Button type="button" disabled={saveNote.isPending || note.trim() === ""} onClick={() => saveNote.mutate(added)}>
                Save note
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
