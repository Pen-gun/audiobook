"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { closeOnRefusal } from "@/features/admin/mutation-helpers";
import type { Genre } from "@/lib/api-types";
import { formatCount } from "@/lib/format";
import { useDeleteGenre } from "../api/use-delete-genre";

export function DeleteGenreDialog({
  genre,
  open,
  onOpenChange,
  onGone,
}: {
  genre: Genre;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGone: () => void;
}) {
  const remove = useDeleteGenre(genre.id, onGone);
  const books = `${formatCount(genre.bookCount)} published ${genre.bookCount === 1 ? "book" : "books"}`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${genre.name}?`}
      body={
        genre.bookCount > 0
          ? `It will be removed from ${books} (and any drafts). The books stay.`
          : "No published books use it."
      }
      confirmLabel="Delete genre"
      destructive
      onConfirm={() => remove.mutateAsync().then(() => {}, closeOnRefusal)}
    />
  );
}
