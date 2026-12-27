"use client";

import type { AdminChapter } from "@audiobook/shared";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreHorizontal, Play, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { InlineTitleEdit } from "@/components/admin/inline-title-edit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { collapseOnRemove } from "@/lib/collapse-on-remove";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

export const TITLE_MAX = 200;

export function ChapterRow({
  chapter,
  position,
  count,
  canEdit,
  previewing,
  previewError,
  onPreview,
  onRenameStart,
  onRename,
  onMove,
  onDelete,
}: {
  chapter: AdminChapter;
  /** From 1 to `count`. */
  position: number;
  count: number;
  canEdit: boolean;
  previewing: boolean;
  previewError: string | null;
  onPreview: () => void;
  onRenameStart: () => void;
  onRename: (title: string) => Promise<void>;
  onMove: (toIndex: number) => void;
  onDelete: () => void;
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: chapter.id,
    disabled: !canEdit,
  });
  const rowRef = useCallback(
    (row: HTMLLIElement | null) => {
      setNodeRef(row);
      const collapse = collapseOnRemove(row);
      return () => {
        setNodeRef(null);
        collapse?.();
      };
    },
    [setNodeRef],
  );
  const [renaming, setRenaming] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  // The title editor replaces the row's controls, so when it closes focus goes back to the menu it came from.
  const wasRenaming = useRef(false);
  useEffect(() => {
    if (wasRenaming.current && !renaming) menuButton.current?.focus();
    wasRenaming.current = renaming;
  }, [renaming]);

  // Runs once the menu has closed: while it is open it keeps focus to itself.
  const afterClose = useRef<(() => void) | null>(null);

  return (
    <li
      ref={rowRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("border-b bg-card py-2 last:border-b-0", isDragging && "relative z-10 shadow-popover")}
    >
      <div className="flex min-h-10 items-center gap-3">
        {canEdit ? (
          <Button
            ref={setActivatorNodeRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${chapter.title}`}
            // On a phone Move up and Move down in the menu take its place.
            className="hidden cursor-grab touch-none text-muted-foreground active:cursor-grabbing md:inline-flex"
          >
            <GripVertical aria-hidden />
          </Button>
        ) : null}
        <span className="text-small w-6 shrink-0 text-right tabular-nums text-muted-foreground">{position}</span>
        {renaming ? (
          <div className="min-w-0 flex-1">
            <InlineTitleEdit
              value={chapter.title}
              maxLength={TITLE_MAX}
              onSave={async (title) => {
                await onRename(title);
                setRenaming(false);
              }}
              onCancel={() => setRenaming(false)}
            />
          </div>
        ) : (
          <>
            <span data-testid="chapter-title" title={chapter.title} className="text-small min-w-0 flex-1 truncate">
              {chapter.title}
            </span>
            <span className="text-small shrink-0 tabular-nums text-muted-foreground">
              {formatClock(chapter.durationSec)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`${previewing ? "Stop" : "Preview"} ${chapter.title}`}
              onClick={onPreview}
            >
              {previewing ? <Square aria-hidden /> : <Play aria-hidden />}
              <span className="hidden sm:inline">{previewing ? "Stop" : "Preview"}</span>
            </Button>
            {canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    ref={menuButton}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Options for ${chapter.title}`}
                  >
                    <MoreHorizontal aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  onCloseAutoFocus={() => {
                    afterClose.current?.();
                    afterClose.current = null;
                  }}
                >
                  <DropdownMenuItem 
                    onSelect={() =>
                      void (afterClose.current = () => {
                        onRenameStart();
                        setRenaming(true);
                      })
                    }
                  >
                    Rename
                  </DropdownMenuItem>
                  {position > 1 ? (
                    <DropdownMenuItem onSelect={() => onMove(position - 2)}>Move up</DropdownMenuItem>
                  ) : null}
                  {position < count ? (
                    <DropdownMenuItem onSelect={() => onMove(position)}>Move down</DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem variant="destructive" onSelect={() => void (afterClose.current = onDelete)}>
                    Delete chapter
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        )}
      </div>
      {previewError ? (
        <p role="alert" className="text-caption mt-1 pl-9 text-destructive">
          {previewError}
        </p>
      ) : null}
    </li>
  );
}
