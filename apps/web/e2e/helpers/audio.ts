import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";

export const SILENCE_URL = `${process.env.E2E_BASE_URL ?? "http://localhost:3001"}/__e2e/silence.wav`;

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

/** Answers the stream endpoint with `url` after `delayMs`. Returns the chapter ids it was asked for. */
export async function mockStreamUrl(page: Page, url: string, delayMs = 0): Promise<string[]> {
  const requests: string[] = [];
  await page.route("**/api/chapters/*/stream", async (route) => {
    requests.push(route.request().url().split("/").at(-2)!);
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ statusCode: 200, data: { url, expiresAt: null }, message: "OK", success: true }),
    });
  });
  return requests;
}

/**
 * Serves the silence over real HTTP but only up to `goodSeconds`. Past that the connection drops and the
 * browser's own range retry gets a 403, like an expired signed URL ("drop"), or it hangs until `release()`
 * ("stall"). page.route cannot simulate either mid-response. Chromium buffers in 32 KB (4 s) blocks and
 * needs about 30 good seconds before it starts to play.
 */
export async function startFaultyAudioServer(fault: "drop" | "stall", goodSeconds: number) {
  const wav = silenceWav();
  const limit = 44 + goodSeconds * 8000;
  let released = false;
  const waiting: (() => void)[] = [];
  const server = createServer((req, res) => {
    const range = /bytes=(\d+)-/.exec(req.headers.range ?? "");
    const start = range ? Number(range[1]) : 0;
    if (fault === "drop" && start >= limit) return void res.writeHead(403).end();
    res.writeHead(range ? 206 : 200, {
      "content-type": "audio/wav",
      "accept-ranges": "bytes",
      "content-length": wav.length - start,
      ...(range ? { "content-range": `bytes ${start}-${wav.length - 1}/${wav.length}` } : {}),
    });
    if (released) return void res.end(wav.subarray(start));
    if (start < limit) res.write(wav.subarray(start, limit));
    const rest = Math.max(start, limit);
    if (fault === "stall") waiting.push(() => res.end(wav.subarray(rest)));
    else setTimeout(() => res.destroy(), 50);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/silence.wav`,
    release() {
      released = true;
      waiting.splice(0).forEach((send) => send());
    },
    close() {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

/**
 * The demo books have no audio, so the stream endpoint answers 404 AUDIO_MISSING. Answer it with
 * the real success envelope pointing at a locally served WAV. Progress calls still hit the real API.
 */
export async function mockChapterAudio(page: Page): Promise<void> {
  const wav = silenceWav();
  await mockStreamUrl(page, SILENCE_URL);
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

/** Silence as a real MP3: MPEG-1 layer III frames of 128 kbps at 44.1 kHz with nothing in them. */
export function silentMp3(seconds: number): Buffer {
  const frame = Buffer.alloc(417); // 144 * 128000 / 44100
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  return Buffer.concat(Array.from({ length: Math.round((seconds * 44100) / 1152) }, () => frame));
}
