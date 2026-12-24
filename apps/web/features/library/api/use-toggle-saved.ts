"use client";

import { useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import type { Me, Paginated } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap, unwrapVoid } from "@/lib/unwrap";

type Saved = { saved: boolean };
type ShelfPages = InfiniteData<Paginated<{ book: { id: string } }>, string | undefined>;

type Removed = { page: number; index: number; item: ShelfPages["pages"][number]["items"][number] };
type Context = { previous: Saved | undefined; removed: Removed | undefined; userId: string | null };

/** Where this book sits on the shelf, so a failed removal can put exactly that item back. */
function locate(shelf: ShelfPages, bookId: string): Removed | undefined {
  for (const [page, { items }] of shelf.pages.entries()) {
    const index = items.findIndex((item) => item.book.id === bookId);
    if (index >= 0) return { page, index, item: items[index]! };
  }
  return undefined;
}

/** Whether cached data is an infinite list (the Saved shelf) and not a per-book `{ saved }` entry under the same prefix. */
const isShelf = (data: unknown): data is ShelfPages =>
  typeof data === "object" && data !== null && "pages" in data && Array.isArray((data as ShelfPages).pages);

/**
 * Saves (`mutate(true)`) or removes (`mutate(false)`) a book. The saved flag changes at once, and a removal also
 * leaves the Saved shelf at once; a failure puts both back, unless another user has signed in since, whose data
 * it must not touch. Toggles of one book run one after the other. The API message reaches the user through the
 * global mutation error toast.
 *
 * `onAdded` and `onRemoved` run when the API agrees. They belong to the mutation, so they still run when the
 * component that started it (a tile that left the shelf) is gone.
 */
export function useToggleSaved(bookId: string, { onAdded, onRemoved }: { onAdded?: () => void; onRemoved?: () => void } = {}) {
  const queryClient = useQueryClient();
  const userId = () => queryClient.getQueryData<Me | null>(qk.me)?.user.id ?? null;
  const key = ["library", "toggle", bookId] as const;
  const shelfKey = qk.library.shelf("saved");

  return useMutation<void, Error, boolean, Context>({
    mutationKey: key,
    scope: { id: `library-toggle-${bookId}` },
    mutationFn: async (next) => {
      if (next) await unwrap(client.api.library[":bookId"].$put({ param: { bookId } }));
      else await unwrapVoid(client.api.library[":bookId"].$delete({ param: { bookId } }));
    },
    onMutate: async (next) => {
      // Stops a page that is still loading from bringing the book back: it was asked for before the removal.
      await queryClient.cancelQueries({ queryKey: shelfKey });
      const previous = queryClient.getQueryData<Saved>(qk.library.saved(bookId));
      const shelf = queryClient.getQueryData<unknown>(shelfKey);
      queryClient.setQueryData<Saved>(qk.library.saved(bookId), { saved: next });
      if (!next && isShelf(shelf)) {
        queryClient.setQueryData<ShelfPages>(shelfKey, {
          ...shelf,
          pages: shelf.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.book.id !== bookId) })),
        });
      }
      // Located before the item is filtered out below.
      return { previous, removed: !next && isShelf(shelf) ? locate(shelf, bookId) : undefined, userId: userId() };
    },
    onError: (_error, _next, context) => {
      // Another user signed in meanwhile: the snapshot is the previous user's.
      if (!context || context.userId !== userId()) return;
      if (context.previous) queryClient.setQueryData(qk.library.saved(bookId), context.previous);
      else void queryClient.invalidateQueries({ queryKey: qk.library.saved(bookId) });
      // Only this book goes back, at its old place. Other removals may be in flight, and a snapshot of the
      // whole shelf would bring their books back as well.
      const { removed } = context;
      const current = queryClient.getQueryData<unknown>(shelfKey);
      if (removed && isShelf(current) && !locate(current, bookId)) {
        queryClient.setQueryData<ShelfPages>(shelfKey, {
          ...current,
          pages: current.pages.map((page, i) => {
            if (i !== Math.min(removed.page, current.pages.length - 1)) return page;
            const items = [...page.items];
            items.splice(Math.min(removed.index, items.length), 0, removed.item);
            return { ...page, items };
          }),
        });
      }
    },
    onSuccess: (_data, next, context) => {
      if (context && context.userId !== userId()) return;
      (next ? onAdded : onRemoved)?.();
    },
    onSettled: (_data, _error, _next, context) => {
      // The last toggle of any book brings the truth back: an earlier one would read pages that another
      // removal is still changing.
      if (queryClient.isMutating({ mutationKey: ["library", "toggle"] }) > 1) return;
      if (context && context.userId !== userId()) return;
      // The shelf prefix covers the per-book entry too. Refetching the pages one after another, each cursor
      // from the page before, also repairs every offset the removal shifted.
      void queryClient.invalidateQueries({ queryKey: shelfKey });
    },
  });
}
