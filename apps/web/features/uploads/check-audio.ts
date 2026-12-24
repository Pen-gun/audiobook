/** The API's rules for chapter audio (UPLOAD_RULES in apps/api/src/lib/storage.ts). */
export const AUDIO_TYPES = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg"];
const AUDIO_MAX_BYTES = 524_288_000;

/** The message to show when the file cannot be uploaded. */
export function checkAudio(file: File): string | undefined {
  if (!AUDIO_TYPES.includes(file.type) || file.size === 0) return "Use an MP3, M4A, AAC or OGG file.";
  if (file.size > AUDIO_MAX_BYTES) return "This file is larger than 500 MB.";
  return undefined;
}
