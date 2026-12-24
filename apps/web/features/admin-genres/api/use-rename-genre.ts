"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, trackUser } from "@/features/admin/mutation-helpers";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { genreWriteFailed, writeGenres } from "./genre-cache";

/** Renames a genre, which also changes its slug. Only a genre that is gone is toasted: the inline editor shows the rest. */
export function useRenameGenre(id: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { toast: false },
    mutationFn: async (name: string) =>
      (await unwrap(client.api.genres[":id"].$patch({ param: { id }, json: { name } }))).genre,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async ({ name, slug }, _name, { sameUser }) => {
      if (!sameUser()) return;
      // The answer has no bookCount, and a rename does not change it.
      await writeGenres(qc, (genres) => genres.map((g) => (g.id === id ? { ...g, name, slug } : g)));
      toast("Genre renamed.");
    },
    onError: (error, _name, ctx) => {
      if (ctx?.sameUser() && hasCode(error, "GENRE_NOT_FOUND")) genreWriteFailed(qc, error);
    },
  });
}
