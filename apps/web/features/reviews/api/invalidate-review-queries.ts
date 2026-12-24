import type { QueryClient } from "@tanstack/react-query";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

/** After any review write: the list, the listener's own review, the book (its rating) and the home page. */
export function invalidateReviewQueries(queryClient: QueryClient, bookId: string, slug: string): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: qk.reviews.list(bookId) }),
    queryClient.invalidateQueries({ queryKey: qk.reviews.mine(bookId) }),
    queryClient.invalidateQueries({ queryKey: qk.books.detail(slug) }),
    queryClient.invalidateQueries({ queryKey: qk.home }),
  ]);
}

/** Who is signed in, to tell a write's own user from one who signed in while it was in flight. */
export function currentUserId(queryClient: QueryClient): string | null {
  return queryClient.getQueryData<Me | null>(qk.me)?.user.id ?? null;
}
