import type { LibrivoxSearchResult } from "@audiobook/shared";

const API_TIMEOUT_MS = 15_000;
const BASE = "https://librivox.org/api/feed/audiobooks";

export type { LibrivoxSearchResult } from "@audiobook/shared";

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LibriVox request failed (${res.status})`);
  const body = (await res.json().catch(() => null)) as { books?: unknown[]; error?: string } | null;
  // LibriVox answers 200/404 with {"error": "..."} when nothing matches.
  if (!body || body.error || !Array.isArray(body.books)) return null;
  return body.books;
}

const num = (v: unknown) => {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
};

function toResult(b: any): LibrivoxSearchResult {
  const authors = Array.isArray(b?.authors)
    ? b.authors
        .map((a: any) => `${a?.first_name ?? ""} ${a?.last_name ?? ""}`.trim())
        .filter(Boolean)
        .join(", ")
    : "";
  return {
    externalId: String(b?.id ?? ""),
    title: String(b?.title ?? ""),
    authors,
    language: String(b?.language ?? ""),
    totalTimeSecs: num(b?.totaltimesecs),
    sectionCount: num(b?.num_sections),
    alreadyImported: false,
  };
}

export async function librivoxSearch(q: string): Promise<LibrivoxSearchResult[]> {
  const enc = encodeURIComponent(q);
  let books = (await getJson(`${BASE}?title=${encodeURIComponent(`^${q}`)}&format=json&extended=1&limit=20`)) as unknown[] | null;
  if (!books?.length) books = (await getJson(`${BASE}?author=${enc}&format=json&extended=1&limit=20`)) as unknown[] | null;
  return (books ?? []).map(toResult).filter((r) => r.externalId);
}

export async function librivoxFetchBook(externalId: string): Promise<unknown> {
  // coverart=1: LibriVox leaves the cover links out unless asked.
  const books = (await getJson(`${BASE}?id=${encodeURIComponent(externalId)}&extended=1&coverart=1&format=json`)) as unknown[] | null;
  if (!books?.length) throw new Error(`LibriVox book ${externalId} not found`);
  return books[0];
}
