"use client";

import type { AdminBook } from "@audiobook/shared";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFileUpload } from "@/features/uploads/api/use-file-upload";
import { checkCover, COVER_TYPES } from "@/features/uploads/check-image";
import { UploadProgress } from "@/features/uploads/components/upload-progress";
import { UPLOAD_FAILED } from "@/features/uploads/upload-to-s3";
import { ApiError } from "@/lib/api-error";
import { refreshAfterError } from "../api/book-cache";
import { useUpdateBook } from "../api/use-update-book";
import { EditorCard } from "./editor-card";
import { UnsavedGuard } from "./unsaved-guard";

function messageFor(err: unknown): string {
  if (err instanceof ApiError && err.code === "INVALID_KEY") return UPLOAD_FAILED;
  return err instanceof Error && err.message ? err.message : UPLOAD_FAILED;
}

export function CoverCard({ book, canEdit }: { book: AdminBook; canEdit: boolean }) {
  const { upload, progress } = useFileUpload("cover", book.id);
  const update = useUpdateBook(book.id);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Counts the picks: whatever belongs to an older one, or to a card that is gone, stops there.
  const pick = useRef(0);
  useEffect(() => () => void (pick.current += 1), []);

  const busy = progress !== null || update.isPending;

  // Remove goes away with the cover, and Upload takes focus only once it is enabled again.
  const uploadButton = useRef<HTMLButtonElement>(null);
  const removed = useRef(false);
  useEffect(() => {
    if (busy || book.coverUrl || !removed.current) return;
    removed.current = false;
    uploadButton.current?.focus();
  }, [busy, book.coverUrl]);

  async function replace(file: File) {
    const mine = ++pick.current;
    setError(null);
    setWarning(null);
    const check = await checkCover(file);
    if (pick.current !== mine) return;
    if (check.error) return setError(check.error);
    setWarning(check.warning ?? null);
    try {
      const coverKey = await upload(file);
      if (coverKey === null || pick.current !== mine) return;
      await update.mutateAsync({ coverKey });
      toast("Cover updated.");
    } catch (err) {
      refreshAfterError(qc, err);
      setError(messageFor(err));
    }
  }

  async function remove() {
    setError(null);
    setWarning(null);
    try {
      removed.current = true;
      await update.mutateAsync({ coverKey: null });
    } catch (err) {
      removed.current = false;
      setError(messageFor(err));
    }
  }

  return (
    <EditorCard title="Cover">
      <UnsavedGuard when={busy} />
      <div className="relative size-40 overflow-hidden rounded-sm bg-placeholder">
        {book.coverUrl ? (
          <Image src={book.coverUrl} alt={`Cover of ${book.title}`} fill sizes="160px" className="object-cover" />
        ) : (
          <div aria-hidden className="flex size-full flex-col justify-between gap-2 p-3">
            <span className="text-h3 line-clamp-3 font-serif break-words">{book.title}</span>
            <span className="text-caption line-clamp-1 text-muted-foreground">{book.authorName}</span>
          </div>
        )}
      </div>
      {warning ? <p className="text-small mt-3 text-warning">{warning}</p> : null}
      {canEdit ? (
        <div className="mt-4 flex flex-col gap-3">
          <input
            ref={input}
            type="file"
            accept={COVER_TYPES.join(",")}
            aria-label="Cover image"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so picking the same file again is a change
              if (file) void replace(file);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={uploadButton}
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              Upload cover
            </Button>
            {book.coverUrl ? (
              <Button type="button" variant="link" size="sm" disabled={busy} onClick={() => void remove()}>
                Remove
              </Button>
            ) : null}
          </div>
          {progress !== null ? <UploadProgress value={progress} /> : null}
          {error ? (
            <p role="alert" className="text-small flex items-start gap-1 text-destructive">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          ) : null}
          <p className="text-caption text-muted-foreground">JPEG, PNG or WebP, up to 5 MB. Square images look best.</p>
        </div>
      ) : null}
    </EditorCard>
  );
}
