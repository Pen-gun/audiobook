"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/**
 * `mutate({ id, note })` sets or clears (`null`) a bookmark's note. Nothing changes on screen until the API
 * agrees, and the caller shows the error under its field, so the global toast is off.
 */
export function useUpdateBookmark(bookId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: ({ id, note }: { id: string; note: string | null }) =>
      unwrap(client.api.bookmarks[":id"].$patch({ param: { id }, json: { note } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.bookmarks(bookId) }),
  });
}
