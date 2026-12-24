"use client";

import type { AdminBook } from "@audiobook/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { BookAbilities } from "../abilities";
import { useDeleteBook } from "../api/use-delete-book";
import { useSetStatus } from "../api/use-set-status";
import { EditorCard } from "./editor-card";

/** Archive, and for a super admin deleting an archived book for good. Not rendered when neither is possible. */
export function DangerZone({ book, abilities }: { book: AdminBook; abilities: BookAbilities }) {
  const router = useRouter();
  const setStatus = useSetStatus(book.id);
  const remove = useDeleteBook(book);
  const [open, setOpen] = useState<"archive" | "delete" | null>(null);
  const close = () => setOpen(null);

  // Archiving removes the button the dialog came from, and for some people this whole card.
  const heading = useRef<HTMLHeadingElement>(null);
  const archived = useRef(false);
  useEffect(() => {
    if (open !== null || !archived.current) return;
    archived.current = false;
    (heading.current ?? document.getElementById("main"))?.focus();
  }, [open]);

  const canArchive = abilities.canArchive && book.status !== "ARCHIVED";
  if (!canArchive && !abilities.canDeletePermanently) return null;

  return (
    <EditorCard title="Danger zone" headingRef={heading}>
      <div className="flex flex-col items-start gap-2">
        {canArchive ? (
          <Button type="button" variant="secondary" onClick={() => setOpen("archive")}>
            Archive book
          </Button>
        ) : null}
        {abilities.canDeletePermanently ? (
          <Button type="button" variant="secondary" className="text-destructive" onClick={() => setOpen("delete")}>
            Delete permanently
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={open === "archive"}
        onOpenChange={close}
        title="Archive this book?"
        body="It will be hidden from listeners. You can restore it later."
        confirmLabel="Archive book"
        destructive
        onConfirm={async () => {
          await setStatus.mutateAsync("ARCHIVED");
          archived.current = true;
          toast("Book archived.");
        }}
      />
      <ConfirmDialog
        open={open === "delete"}
        onOpenChange={close}
        title={`Delete "${book.title}" permanently?`}
        body="This removes the book, its chapters and uploaded files. This can't be undone."
        confirmLabel="Delete permanently"
        destructive
        requireText={book.title}
        onConfirm={async () => {
          await remove.mutateAsync();
          router.replace("/admin/books");
          toast("Book deleted.");
        }}
      />
    </EditorCard>
  );
}
