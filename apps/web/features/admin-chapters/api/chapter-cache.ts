import type { AdminBook, AdminChapter } from "@audiobook/shared";
import type { QueryClient } from "@tanstack/react-query";
import { invalidateBookLists } from "@/features/admin-books/api/book-cache";
import { qk } from "@/lib/query-keys";

/**
 * All chapter writes of one book run one after another, in the order they were made. Pass it to `useMutation`.
 * So a reorder never names a chapter that an earlier write has just removed, and two orders cannot cross.
 */
export const chapterScope = (bookId: string) => ({ id: `chapters-${bookId}` });

/** Applies a finished write to the cached book, then fetches the book again (its length and order changed too). */
export async function writeChapters(
  qc: QueryClient,
  bookId: string,
  update: (chapters: AdminChapter[]) => AdminChapter[],
): Promise<void> {
  const queryKey = qk.admin.books.detail(bookId);
  await qc.cancelQueries({ queryKey }); // a running refetch is older than this write
  const book = qc.setQueryData<AdminBook>(queryKey, (old) => old && { ...old, chapters: update(old.chapters) });
  void qc.invalidateQueries({ queryKey });
  invalidateBookLists(qc, { publicToo: book?.status === "PUBLISHED" });
}
