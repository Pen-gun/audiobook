"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap, unwrapVoid } from "@/lib/unwrap";

type Saved = { saved: boolean };

/**
 * Saves (`mutate(true)`) or removes (`mutate(false)`) a book. The saved flag changes at once; a failure puts
 * it back, unless another user has signed in since, whose data it must not touch. Toggles of one book run one
 * after the other. The API message reaches the user through the global mutation error toast.
 */
export function useToggleSaved(bookId: string) {
  const queryClient = useQueryClient();
  const userId = () => queryClient.getQueryData<Me | null>(qk.me)?.user.id ?? null;
  const key = ["library", "toggle", bookId] as const;

  return useMutation<void, Error, boolean, { previous: Saved | undefined; userId: string | null }>({
    mutationKey: key,
    scope: { id: `library-toggle-${bookId}` },
    mutationFn: async (next) => {
      if (next) await unwrap(client.api.library[":bookId"].$put({ param: { bookId } }));
      else await unwrapVoid(client.api.library[":bookId"].$delete({ param: { bookId } }));
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: qk.library.saved(bookId) });
      const previous = queryClient.getQueryData<Saved>(qk.library.saved(bookId));
      queryClient.setQueryData<Saved>(qk.library.saved(bookId), { saved: next });
      return { previous, userId: userId() };
    },
    onError: (_error, _next, context) => {
      // Another user signed in meanwhile: the snapshot is the previous user's.
      if (!context || context.userId !== userId()) return;
      if (context.previous) queryClient.setQueryData(qk.library.saved(bookId), context.previous);
      else void queryClient.invalidateQueries({ queryKey: qk.library.saved(bookId) });
    },
    onSettled: (_data, _error, _next, context) => {
      // The last toggle in line brings the truth back; an earlier one would flicker the button.
      if (queryClient.isMutating({ mutationKey: key }) > 1) return;
      if (context && context.userId !== userId()) return;
      void queryClient.invalidateQueries({ queryKey: qk.library.saved(bookId) });
      void queryClient.invalidateQueries({ queryKey: qk.library.shelf("saved") });
    },
  });
}
