"use client";

import { useQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";

/** Genres that have published books (`all` is not passed). */
export function useGenres() {
  return useQuery({
    queryKey: qk.genres(false),
    queryFn: async () => (await unwrap(client.api.genres.$get({ query: {} }))).genres,
  });
}
