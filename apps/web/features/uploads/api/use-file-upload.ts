"use client";

import type { PresignResult, PresignUploadBody } from "@audiobook/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { uploadToS3 } from "../upload-to-s3";

export function presignUpload(json: PresignUploadBody, signal?: AbortSignal): Promise<PresignResult> {
  return unwrap(client.api.admin.uploads.presign.$post({ json }, { init: { signal } }));
}

/**
 * Uploads one file at a time for a book, with a fresh presigned URL every time. `upload` resolves with the object
 * key, or with null when it was cancelled, replaced by another upload, or the component went away: the caller
 * then saves nothing. It rejects with the message to show. `progress` is 0 to 100, or null when idle.
 */
export function useFileUpload(kind: PresignUploadBody["kind"], bookId: string) {
  const [progress, setProgress] = useState<number | null>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setProgress(null);
  }, []);

  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      current.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      current.current = controller;
      setProgress(0);
      try {
        const { key, uploadUrl } = await presignUpload(
          { kind, bookId, contentType: file.type, sizeBytes: file.size },
          signal,
        );
        await uploadToS3(uploadUrl, file, (pct) => (signal.aborted ? undefined : setProgress(pct)), signal);
        return signal.aborted ? null : key;
      } catch (error) {
        if (signal.aborted) return null;
        throw error;
      } finally {
        if (current.current === controller) {
          current.current = null;
          setProgress(null);
        }
      }
    },
    [kind, bookId],
  );

  return { upload, cancel, progress };
}
