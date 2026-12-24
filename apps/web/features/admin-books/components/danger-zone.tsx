"use client";

import type { AdminBook } from "@audiobook/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useIsMounted } from "usehooks-ts";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { BookAbilities } from "../abilities";
import { StatusChangedError } from "../api/check-status";
import { useDeleteBook } from "../api/use-delete-book";
import { useSetStatus } from "../api/use-set-status";
import { EditorCard } from "./editor-card";

/** Archive, and for a super admin deleting an archived book for good. Not rendered when neither is possible. */
export function DangerZone({ book, abilities }: { book: AdminBook; abilities: BookAbilities }) {
  const router = useRouter();
  const setStatus = useSetStatus(book);
  const remove = useDeleteBook(book);
  const isMounted = useIsMounted();
  const [open, setOpen] = useState<"archive" | "delete" | null>(null);
  const close = () => setOpen(null);

  // A new status removes the button the dialog came from, and for some people this whole card.
  const heading = useRef<HTMLHeadingElement>(null);
  const changed = useRef(false);
  useEffect(() => {
    if (open !== null || !changed.current) return;
    changed.current = false;
    (heading.current ?? document.getElementById("main"))?.focus();
  }, [open]);

  /** The dialog asked about a book that is no longer like that, so it closes. Other failures stay in it. */
  function closeIfChanged(err: unknown) {
    if (!(err instanceof StatusChangedError)) throw err;
    changed.current = true;
    toast.error(err.message);
  }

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
          try {
            await setStatus.mutateAsync("ARCHIVED");
          } catch (err) {
            return closeIfChanged(err);
          }
          changed.current = true;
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
          try {
            await remove.mutateAsync();
          } catch (err) {
            return closeIfChanged(err);
          }
          if (isMounted()) router.replace("/admin/books"); // not away from a page opened meanwhile
          toast("Book deleted.");
        }}
      />
    </EditorCard>
  );
}
