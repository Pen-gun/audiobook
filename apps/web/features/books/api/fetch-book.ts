import type { BookDetail } from "@/lib/api-types";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** `GET /api/books/:slug`. The API answers `{ book }`; everything in the app holds the bare `BookDetail`. */
export function fetchBook(slug: string, init?: { signal?: AbortSignal }): Promise<BookDetail> {
  return unwrap<{ book: BookDetail }>(
    client.api.books[":slug"].$get({ param: { slug } }, init?.signal ? { init: { signal: init.signal } } : undefined),
  ).then((res) => res.book);
}
