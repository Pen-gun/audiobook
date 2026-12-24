/** The API's rules for a cover (UPLOAD_RULES in apps/api/src/lib/storage.ts). */
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];
const COVER_MAX_BYTES = 5_242_880;

/** Checks a cover before anything is uploaded. An `error` stops the upload, a `warning` does not. */
export async function checkCover(file: File): Promise<{ error?: string; warning?: string }> {
  if (!COVER_TYPES.includes(file.type) || file.size === 0) return { error: "Use a JPEG, PNG or WebP image." };
  if (file.size > COVER_MAX_BYTES) return { error: "This image is larger than 5 MB." };
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    if (width !== height) return { warning: `This image is ${width}×${height}. Square covers look best.` };
  } catch {
    // The size is only for the hint.
  }
  return {};
}
