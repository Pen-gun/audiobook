import { MAX_SECONDS } from "./parse-length";

const TIMEOUT_MS = 15_000;

/**
 * The length of an audio file or link in whole seconds, read from its metadata without playing it. Null when it
 * cannot be read: an error, no answer, or a stream or VBR file that reports Infinity or NaN.
 */
export function readDuration(source: string | File): Promise<number | null> {
  return new Promise((resolve) => {
    const objectUrl = typeof source === "string" ? null : URL.createObjectURL(source);
    const audio = new Audio();
    let settled = false;
    const finish = (seconds: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute("src");
      audio.load(); // stops the download
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const rounded = Math.round(seconds);
      resolve(rounded >= 1 && rounded <= MAX_SECONDS ? rounded : null); // false for NaN too
    };
    const timer = setTimeout(() => finish(NaN), TIMEOUT_MS);
    audio.addEventListener("loadedmetadata", () => finish(audio.duration));
    audio.addEventListener("error", () => finish(NaN));
    audio.preload = "metadata";
    audio.src = objectUrl ?? (source as string);
  });
}
