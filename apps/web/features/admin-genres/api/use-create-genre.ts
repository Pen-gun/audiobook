"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { trackUser } from "@/features/admin/mutation-helpers";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { genreWriteFailed, nameError, writeGenres } from "./genre-cache";

export const CREATE_GENRE_KEY = ["admin", "genres", "create"];

/** Adds a genre. A refused name is not toasted: the form shows it. */
export function useCreateGenre() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: CREATE_GENRE_KEY,
    meta: { toast: false },
    mutationFn: async (name: string) => (await unwrap(client.api.genres.$post({ json: { name } }))).genre,
    onMutate: () => ({ sameUser: trackUser(qc) }),
    onSuccess: async (genre, _name, { sameUser }) => {
      if (!sameUser()) return;
      await writeGenres(qc, (genres) => [...genres.filter((g) => g.id !== genre.id), genre]);
      toast("Genre added.");
    },
    onError: (error, _name, ctx) => {
      if (ctx?.sameUser() && !nameError(error)) genreWriteFailed(qc, error);
    },
  });
}
