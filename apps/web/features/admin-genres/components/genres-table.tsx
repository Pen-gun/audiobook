"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { InlineTitleEdit } from "@/components/admin/inline-title-edit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasCode } from "@/features/admin/mutation-helpers";
import { stacked } from "@/features/admin/stacked-table";
import type { Genre } from "@/lib/api-types";
import { collapseOnRemove } from "@/lib/collapse-on-remove";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { nameError } from "../api/genre-cache";
import { useRenameGenre } from "../api/use-rename-genre";
import { DeleteGenreDialog } from "./delete-genre-dialog";

const SKELETON_ROWS = 6;
type Action = "rename" | "delete";

function GenreRow({ genre, onGone }: { genre: Genre; onGone: (id: string) => void }) {
  const qc = useQueryClient();
  const rename = useRenameGenre(genre.id);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const chosen = useRef<Action | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const href = `/browse?genre=${encodeURIComponent(genre.slug)}`;

  function stopRenaming() {
    setRenaming(false);
    trigger.current?.focus();
  }

  async function onSave(name: string) {
    try {
      await rename.mutateAsync(name);
    } catch (error) {
      // Gone: the hook has said so and refetches, so there is nothing left to edit.
      if (!hasCode(error, "GENRE_NOT_FOUND")) {
        const message = nameError(error);
        throw message ? new Error(message) : error;
      }
      onGone(genre.id);
    }
    stopRenaming();
  }

  return (
    <TableRow ref={collapseOnRemove} className={cn("relative", stacked.row)}>
      <TableCell className={cn(stacked.cell, "break-words max-md:w-full max-md:pr-12", renaming && "max-md:pl-1")}>
        {renaming ? (
          <InlineTitleEdit
            value={genre.name}
            maxLength={60}
            label="Genre name"
            emptyMessage="Enter a name."
            helper={
              genre.bookCount > 0
                ? "Renaming changes the Browse link. Old links to this genre will stop working."
                : undefined
            }
            onSave={onSave}
            onCancel={stopRenaming}
          />
        ) : (
          <span className="font-medium">{genre.name}</span>
        )}
      </TableCell>
      <TableCell className="max-md:hidden">
        <a
          href={href}
          target="_blank"
          rel="noopener"
          title={href}
          className="text-caption block max-w-64 truncate font-mono text-primary underline-offset-4 hover:underline"
        >
          {href}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </TableCell>
      <TableCell className={cn(stacked.cell, "text-right tabular-nums max-md:text-left max-md:text-muted-foreground")}>
        {formatCount(genre.bookCount)}
        <span className="md:hidden"> published {genre.bookCount === 1 ? "book" : "books"}</span>
      </TableCell>
      <TableCell className="w-12 max-md:absolute max-md:top-1 max-md:right-0 max-md:p-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={trigger} variant="ghost" size="icon-sm" aria-label={`Options for ${genre.name}`}>
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              // Acting only now: while the menu closes it still pulls focus back, away from the new input.
              const action = chosen.current;
              chosen.current = null;
              if (action === "rename") {
                event.preventDefault();
                setRenaming(true);
              } else if (action === "delete") {
                setDeleting(true);
              }
            }}
          >
            <DropdownMenuItem
              onSelect={() => {
                chosen.current = "rename";
              }}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                chosen.current = "delete";
                // The dialog says how many books use the genre: read that number again.
                void qc.invalidateQueries({ queryKey: ["genres"] });
              }}
            >
              Delete genre
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DeleteGenreDialog
          genre={genre}
          open={deleting}
          onOpenChange={setDeleting}
          onGone={() => onGone(genre.id)}
        />
      </TableCell>
    </TableRow>
  );
}

export function GenresTable({
  genres,
  loading = false,
  onGone,
}: {
  genres: Genre[];
  loading?: boolean;
  /** The genre was deleted, here or elsewhere, and is about to leave the list. */
  onGone: (id: string) => void;
}) {
  return (
    <Table aria-label="Genres" aria-busy={loading || undefined} className={stacked.table}>
      <TableHeader className={stacked.header}>
        <TableRow className="h-10">
          <TableHead>Name</TableHead>
          <TableHead>Link</TableHead>
          <TableHead className="text-right">Published books</TableHead>
          <TableHead>
            <span className="sr-only">Options</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className={stacked.body}>
        {loading
          ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <TableRow key={i} className={stacked.row}>
                <TableCell className={stacked.cell}>
                  <Skeleton className="h-4 w-40" />
                </TableCell>
                <TableCell className="max-md:hidden">
                  <Skeleton className="h-4 w-56" />
                </TableCell>
                <TableCell className={stacked.cell}>
                  <Skeleton className="h-4 w-8 md:ml-auto" />
                </TableCell>
                <TableCell className="max-md:hidden" />
              </TableRow>
            ))
          : genres.map((genre) => <GenreRow key={genre.id} genre={genre} onGone={onGone} />)}
      </TableBody>
    </Table>
  );
}
