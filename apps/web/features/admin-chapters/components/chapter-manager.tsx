"use client";

import type { AdminBook, AdminChapter } from "@audiobook/shared";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { EditorCard } from "@/features/admin-books/components/editor-card";
import { ApiError } from "@/lib/api-error";
import { formatDuration } from "@/lib/format";
import { useDeleteChapter } from "../api/use-delete-chapter";
import { useRenameChapter } from "../api/use-rename-chapter";
import { useReorderChapters } from "../api/use-reorder-chapters";
import { useChapterPreview } from "../hooks/use-chapter-preview";
import { AddChapterPanel } from "./add-chapter-panel";
import { ChapterRow } from "./chapter-row";
import { movedTo, SortableList } from "./sortable-list";

/** The Chapters card of the book editor. Without `canEdit` it is a list with previews. */
export function ChapterManager({ book, canEdit }: { book: AdminBook; canEdit: boolean }) {
  const { ordered: chapters, move, saving } = useReorderChapters(book.id, book.chapters);
  const [moved, setMoved] = useState("");
  const rename = useRenameChapter(book.id);
  const remove = useDeleteChapter(book.id);
  const preview = useChapterPreview(book.chapters);
  // Kept after the dialog closes, so its title does not change while it fades out.
  const [deleting, setDeleting] = useState<AdminChapter | null>(null);
  const [asking, setAsking] = useState(false);
  // The dialog came from the deleted row's menu, so there is nothing to give focus back to.
  const heading = useRef<HTMLHeadingElement>(null);
  const deleted = useRef(false);
  useEffect(() => {
    if (asking || !deleted.current) return;
    deleted.current = false;
    heading.current?.focus();
  }, [asking]);
  /** The open add panel. A new key resets it after a chapter was added. */
  const [panel, setPanel] = useState<{ key: number; number: number } | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !panel) addRef.current?.focus();
    wasOpen.current = panel !== null;
  }, [panel]);
  const addButton = canEdit ? (
    <Button
      ref={addRef}
      type="button"
      variant="secondary"
      onClick={() => setPanel({ key: 0, number: chapters.length + 1 })}
    >
      <Plus aria-hidden />
      Add chapter
    </Button>
  ) : null;
  const total = chapters.reduce((sum, c) => sum + c.durationSec, 0);

  async function confirmDelete(chapter: AdminChapter) {
    try {
      await remove.mutateAsync(chapter.id);
    } catch (err) {
      if (!(err instanceof ApiError) || err.code !== "LAST_CHAPTER") throw err;
      toast.error("A published book must keep at least one chapter. Unpublish it first.");
      return;
    }
    deleted.current = true;
    toast("Chapter deleted.");
  }

  return (
    <EditorCard
      title="Chapters"
      headingRef={heading}
      aside={
        chapters.length > 0 ? (
          <p className="text-small text-muted-foreground">
            {`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"} · ${formatDuration(total)}`}
          </p>
        ) : null
      }
    >
      {chapters.length === 0 ? (
        panel ? null : (
          <EmptyState
            title="No chapters yet"
            body="Add the first chapter to make this book playable."
            action={addButton}
          />
        )
      ) : (
        <SortableList chapters={chapters} busy={saving} onMove={move}>
          {chapters.map((chapter, i) => (
            <ChapterRow
              key={chapter.id}
              chapter={chapter}
              position={i + 1}
              count={chapters.length}
              canEdit={canEdit}
              previewing={preview.playingId === chapter.id}
              previewError={preview.error?.id === chapter.id ? preview.error.message : null}
              onPreview={() => void preview.toggle(chapter.id)}
              // The title editor hides the Stop button.
              onRenameStart={() => (preview.playingId === chapter.id ? preview.stop() : undefined)}
              onRename={async (title) => void (await rename.mutateAsync({ chapterId: chapter.id, title }))}
              onMove={(toIndex) => {
                if (move(chapter.id, toIndex)) setMoved(movedTo(chapter.title, toIndex + 1));
              }}
              onDelete={() => {
                setDeleting(chapter);
                setAsking(true);
              }}
            />
          ))}
        </SortableList>
      )}
      {panel && canEdit ? (
        <AddChapterPanel
          key={panel.key}
          bookId={book.id}
          defaultTitle={`Chapter ${panel.number}`}
          onAdded={(chapter) => setPanel({ key: panel.key + 1, number: chapter.order + 1 })}
          onClose={() => setPanel(null)}
        />
      ) : chapters.length > 0 ? (
        <div className="mt-4 empty:hidden">{addButton}</div>
      ) : null}
      {/* Moves made in the menu. Dragging has its own announcements. */}
      <p role="status" className="sr-only">
        {moved}
      </p>
      <ConfirmDialog
        open={asking && deleting !== null}
        onOpenChange={setAsking}
        title={`Delete "${deleting?.title}"?`}
        body="The audio file will be removed too. Anyone part-way through it will resume at the start of the next chapter. This can't be undone."
        confirmLabel="Delete chapter"
        destructive
        onConfirm={() => (deleting ? confirmDelete(deleting) : Promise.resolve())}
      />
    </EditorCard>
  );
}
