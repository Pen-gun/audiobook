import type { Page } from "@playwright/test";

export const SILENCE_URL = "http://localhost:3001/__e2e/silence.wav";

/** Mono 8 kHz 8-bit PCM silence with a correct RIFF header (8-bit PCM silence is 0x80). */
export function silenceWav(seconds = 60, sampleRate = 8000): Buffer {
  const dataSize = seconds * sampleRate;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate, 28); // byte rate (1 byte per sample)
  header.writeUInt16LE(1, 32); // block align
  header.writeUInt16LE(8, 34); // bits per sample
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.alloc(dataSize, 0x80)]);
}

/**
 * The demo books have no audio, so the stream endpoint answers 404 AUDIO_MISSING. Answer it with
 * the real success envelope pointing at a locally served WAV. Progress calls still hit the real API.
 */
export async function mockChapterAudio(page: Page): Promise<void> {
  const wav = silenceWav();
  await page.route("**/api/chapters/*/stream", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        statusCode: 200,
        data: { url: SILENCE_URL, expiresAt: null },
        message: "OK",
        success: true,
      }),
    }),
  );
  await page.route(SILENCE_URL, (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
    if (!range) {
      return route.fulfill({
        status: 200,
        contentType: "audio/wav",
        headers: { "accept-ranges": "bytes" },
        body: wav,
      });
    }
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({
      status: 206,
      contentType: "audio/wav",
      headers: {
        "accept-ranges": "bytes",
        "content-range": `bytes ${start}-${end}/${wav.length}`,
      },
      body: wav.subarray(start, end + 1),
    });
  });
}
