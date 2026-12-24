"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";

/**
 * `mutate(id)` deletes a bookmark. The row leaves the list only once the API agrees: a failed delete leaves it
 * in place and the global toast says so.
 */
export function useDeleteBookmark(bookId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrapVoid(client.api.bookmarks[":id"].$delete({ param: { id } })),
    onSuccess: () => toast("Bookmark deleted."),
    // Also after a failure: a 404 means it is already gone, and the list should say so.
    // Not returned: awaiting the refetch would delay the caller's own onSuccess until its row is already gone.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.bookmarks(bookId) });
    },
  });
}
