"use client";

import type { AdminChapter } from "@audiobook/shared";
import { MoreHorizontal, Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InlineTitleEdit } from "@/components/admin/inline-title-edit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatClock } from "@/lib/format";

export const TITLE_MAX = 200;

export function ChapterRow({
  chapter,
  position,
  canEdit,
  previewing,
  previewError,
  onPreview,
  onRename,
  onDelete,
}: {
  chapter: AdminChapter;
  position: number;
  canEdit: boolean;
  previewing: boolean;
  previewError: string | null;
  onPreview: () => void;
  onRename: (title: string) => Promise<void>;
  onDelete: () => void;
}) {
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
    <li className="border-b py-2 last:border-b-0">
      <div className="flex min-h-10 items-center gap-3">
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
                  <DropdownMenuItem onSelect={() => void (afterClose.current = () => setRenaming(true))}>
                    Rename
                  </DropdownMenuItem>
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
