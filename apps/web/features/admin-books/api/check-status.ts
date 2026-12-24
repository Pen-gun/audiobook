import type { AdminBook } from "@audiobook/shared";
import type { QueryClient } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { invalidateBookLists, sameUser, storeBook } from "./book-cache";

/** The book was no longer in the status the user acted on. The cache holds the fresh one, and nothing was sent. */
export class StatusChangedError extends Error {
  constructor() {
    super("This book's status changed. Check it and try again.");
  }
}

/**
 * Call it right before a status change, an archive or a delete: it asks the API for the book and rejects when its
 * status is not the one on screen. The API takes no "only if it is still a draft", so a change made between this
 * answer and the write that follows is still overwritten. That gap is one request long, not as long as the page
 * was open.
 */
export async function checkStatus(qc: QueryClient, { id, status }: Pick<AdminBook, "id" | "status">): Promise<void> {
  const stillSameUser = sameUser(qc);
  const { book } = await unwrap(client.api.admin.books[":id"].$get({ param: { id } }));
  if (!stillSameUser()) throw new Error("Someone else signed in. Nothing was changed.");
  if (book.status === status) return;
  await storeBook(qc, book);
  invalidateBookLists(qc, { publicToo: true });
  throw new StatusChangedError();
}
