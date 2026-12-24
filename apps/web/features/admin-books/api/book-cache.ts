import type { AdminBook } from "@audiobook/shared";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-error";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

/** Every admin books list, whatever its search and status. */
const ADMIN_LISTS = ["admin", "books"] as const;
/** Where listeners see books: home, browse and book pages, their shelves and progress, and the genre counts. */
const PUBLIC = [qk.home, ["books"], ["library"], ["progress"], ["genres"]] as const;

/**
 * Remembers who is signed in now. The returned check is false once someone else is, so a response that arrives
 * after a sign-out never writes the previous user's data into the new user's cache.
 */
export function sameUser(qc: QueryClient): () => boolean {
  const id = () => qc.getQueryData<Me | null>(qk.me)?.user.id;
  const before = id();
  return () => before === undefined || before === id();
}

export function invalidateBookLists(qc: QueryClient, { publicToo }: { publicToo: boolean }): void {
  void qc.invalidateQueries({ queryKey: ADMIN_LISTS });
  if (publicToo) for (const queryKey of PUBLIC) void qc.invalidateQueries({ queryKey });
}

/**
 * After a failed write. The change may have reached the server although its answer did not, or the book changed
 * elsewhere, so it is fetched again. A 403 means the permissions on screen are old.
 */
export function refreshAfterError(qc: QueryClient, error: unknown, bookId?: string): void {
  if (bookId) void qc.invalidateQueries({ queryKey: qk.admin.books.detail(bookId) });
  if (error instanceof ApiError && error.status === 403) void qc.invalidateQueries({ queryKey: qk.permissions });
}

/** Listeners can no longer open the book. Dropped, not invalidated: a refetch that fails would keep showing it. */
export function forgetPublicBook(qc: QueryClient, slug: string): void {
  qc.removeQueries({ queryKey: qk.books.detail(slug) });
}

/**
 * Stores the book an API write answered with, then fetches it again. A refetch already running is older, so it is
 * cancelled. The new one is needed because the answers of two overlapping writes (a publish and a chapter rename)
 * can arrive the other way round: whichever is last here, its refetch has both.
 */
export async function storeBook(qc: QueryClient, book: AdminBook): Promise<void> {
  const queryKey = qk.admin.books.detail(book.id);
  await qc.cancelQueries({ queryKey });
  qc.setQueryData<AdminBook>(queryKey, book);
  void qc.invalidateQueries({ queryKey });
}
