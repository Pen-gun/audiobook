import { expect, type APIRequestContext } from "@playwright/test";
import { API_URL } from "../../lib/env";

export type BookRef = {
  id: string;
  title: string;
  chapters: { id: string; order: number; title: string; durationSec: number }[];
};

const origin = (baseURL: string) => ({ Origin: new URL(baseURL).origin });

/** The public book, with chapter ids and durations, read through the API. */
export async function bookBySlug(request: APIRequestContext, slug: string): Promise<BookRef> {
  const res = await request.get(`${API_URL}/api/books/${slug}`);
  expect(res.ok()).toBe(true);
  return (await res.json()).data.book;
}

/** Writes progress as the fixture whose session the request context holds. A last chapter at its end finishes the book. */
export async function putProgress(
  request: APIRequestContext,
  baseURL: string,
  bookId: string,
  chapterId: string,
  positionSec: number,
) {
  const res = await request.put(`${API_URL}/api/progress/${bookId}`, {
    headers: origin(baseURL),
    data: { chapterId, positionSec },
  });
  expect(res.ok()).toBe(true);
}

export async function setSaved(request: APIRequestContext, baseURL: string, bookId: string, saved: boolean) {
  const url = `${API_URL}/api/library/${bookId}`;
  const res = saved
    ? await request.put(url, { headers: origin(baseURL) })
    : await request.delete(url, { headers: origin(baseURL) });
  expect([200, 204, 404]).toContain(res.status());
}

export async function deleteOwnReview(request: APIRequestContext, baseURL: string, bookId: string) {
  const res = await request.delete(`${API_URL}/api/reviews/${bookId}`, { headers: origin(baseURL) });
  expect([200, 204, 404]).toContain(res.status());
}

export async function deleteAllBookmarks(request: APIRequestContext, baseURL: string, bookId: string) {
  const res = await request.get(`${API_URL}/api/bookmarks?bookId=${bookId}`);
  if (!res.ok()) return;
  const list: { id: string }[] = (await res.json()).data.bookmarks;
  for (const b of list) await request.delete(`${API_URL}/api/bookmarks/${b.id}`, { headers: origin(baseURL) });
}

/** The saved progress row of the fixture whose session the request context holds, or null. */
export async function getProgress(request: APIRequestContext, bookId: string) {
  const res = await request.get(`${API_URL}/api/progress/${bookId}`);
  expect(res.ok()).toBe(true);
  return (await res.json()).data.progress as { chapterId: string; positionSec: number; completedAt: string | null } | null;
}
