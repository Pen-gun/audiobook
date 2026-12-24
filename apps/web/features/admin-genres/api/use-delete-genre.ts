"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, isRefusal, trackUser } from "@/features/admin/mutation-helpers";
import { client } from "@/lib/rpc";
import { unwrapVoid } from "@/lib/unwrap";
import { genreWriteFailed, writeGenres } from "./genre-cache";

/**
 * Deletes a genre; its books stay. `onGone` runs just before the genre leaves the list, deleted here or
 * elsewhere. A refusal is toasted, other failures are left to the confirm dialog.
 */
export function useDeleteGenre(id: string, onGone: () => void) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: () => unwrapVoid(client.api.genres[":id"].$delete({ param: { id } })),
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (_data, _vars, { sameUser }) => {
      if (!sameUser()) return;
      onGone();
      await writeGenres(qc, (genres) => genres.filter((g) => g.id !== id));
      toast("Genre deleted.");
    },
    onError: (error, _vars, ctx) => {
      if (!ctx?.sameUser() || !isRefusal(error)) return;
      if (hasCode(error, "GENRE_NOT_FOUND")) onGone();
      genreWriteFailed(qc, error);
    },
  });
}
