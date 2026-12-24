"use client";

import { Ellipsis } from "lucide-react";
import { useId, useRef, useState } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/features/access-control/api/use-me";
import { usePlayBook } from "@/features/player/api/use-play-book";
import type { BookDetail, Bookmark } from "@/lib/api-types";
import { formatClock } from "@/lib/format";
import { useBookmarks } from "../api/use-bookmarks";
import { useDeleteBookmark } from "../api/use-delete-bookmark";
import { useUpdateBookmark } from "../api/use-update-bookmark";

const NOTE_MAX = 500;

function BookmarkRow({ book, bookmark }: { book: BookDetail; bookmark: Bookmark }) {
  const { playBook } = usePlayBook();
  const update = useUpdateBookmark(book.id);
  const remove = useDeleteBookmark(book.id);
  const noteId = useId();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  /** Covers the gap between a click and the mutation's pending state. */
  const deleting = useRef(false);

  const chapter = book.chapters.find((c) => c.id === bookmark.chapterId);
  // A chapter that no longer exists keeps its bookmark: it shows a dash and Delete still works.
  const label = `Ch. ${chapter ? chapter.order : "—"} · ${formatClock(bookmark.positionSec)}`;

  function startEdit() {
    setNote(bookmark.note ?? "");
    update.reset();
    setEditing(true);
  }

  function save() {
    if (update.isPending) return;
    const text = note.trim();
    update.mutate(
      { id: bookmark.id, note: text === "" ? null : text },
      { onSuccess: () => setEditing(false) },
    );
  }

  function del() {
    if (deleting.current || remove.isPending) return;
    deleting.current = true;
    remove.mutate(bookmark.id, {
      onSettled: () => {
        deleting.current = false;
      },
    });
  }

  return (
    <li className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-small font-medium tabular-nums">{label}</p>
          {bookmark.note && !editing ? <p className="text-small break-words text-muted-foreground">{bookmark.note}</p> : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Play bookmark: ${label}`}
          disabled={!chapter}
          onClick={() => void playBook(book, { chapterId: bookmark.chapterId, positionSec: bookmark.positionSec })}
        >
          Play
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Bookmark options" disabled={remove.isPending}>
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={startEdit}>Edit note</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={del}>
              Delete bookmark
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            id={noteId}
            aria-label={`Note for ${label}`}
            value={note}
            maxLength={NOTE_MAX}
            autoFocus
            aria-describedby={`${noteId}-count`}
            onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
          />
          <p id={`${noteId}-count`} className="text-caption text-right text-muted-foreground tabular-nums">
            {note.length}/{NOTE_MAX}
          </p>
          {update.isError ? (
            <p role="alert" className="text-small text-destructive">
              {update.error.message}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={update.isPending} onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" loading={update.isPending} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** The signed-in listener's bookmarks in this book. Signed out, nothing renders. */
export function BookmarkList({ book }: { book: BookDetail }) {
  const me = useMe();
  const bookmarks = useBookmarks(book.id, !!me.data);
  if (!me.data) return null;

  return (
    <section aria-labelledby="bookmarks-title" className="flex flex-col gap-4">
      <h2 id="bookmarks-title" className="text-h2">
        Your bookmarks
      </h2>
      {bookmarks.isPending ? (
        <div aria-hidden className="flex flex-col gap-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : bookmarks.isError && !bookmarks.data ? (
        <SectionError message="We couldn't load your bookmarks." onRetry={() => void bookmarks.refetch()} />
      ) : bookmarks.data.length === 0 ? (
        <p className="text-small text-muted-foreground">
          No bookmarks yet. Use the bookmark button in the player to mark a moment.
        </p>
      ) : (
        <ul>
          {bookmarks.data.map((bookmark) => (
            <BookmarkRow key={bookmark.id} book={book} bookmark={bookmark} />
          ))}
        </ul>
      )}
    </section>
  );
}
