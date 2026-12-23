import type { PresignResult, PresignUploadBody } from "@audiobook/shared";
import { UPLOAD_RULES, buildObjectKey, presignPut } from "#src/lib/storage";

export class UploadError extends Error {
  constructor(
    public code: "UNSUPPORTED_TYPE" | "FILE_TOO_LARGE",
    message: string,
  ) {
    super(message);
  }
}

/** Validates against UPLOAD_RULES, then returns a presigned PUT for a fresh key under the book. */
export async function presignUpload(body: PresignUploadBody): Promise<PresignResult> {
  const rule = UPLOAD_RULES[body.kind];
  if (!(rule.types as readonly string[]).includes(body.contentType)) {
    throw new UploadError("UNSUPPORTED_TYPE", `Content type ${body.contentType} is not allowed for ${body.kind}`);
  }
  if (body.sizeBytes > rule.maxBytes) {
    throw new UploadError("FILE_TOO_LARGE", `File exceeds ${rule.maxBytes} bytes`);
  }
  const key = buildObjectKey(body.kind, body.bookId, body.contentType);
  const { url, expiresAt } = await presignPut(key, body.contentType, body.sizeBytes);
  return { key, uploadUrl: url, expiresAt };
}
