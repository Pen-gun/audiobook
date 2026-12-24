"use client";

import { useQuery } from "@tanstack/react-query";
import { client } from "@/lib/rpc";
import { qk } from "@/lib/query-keys";
import { unwrap } from "@/lib/unwrap";

/** Genres that have published books; `all: true` also returns empty ones (admin pages and pickers). */
export function useGenres({ all = false }: { all?: boolean } = {}) {
  return useQuery({
    queryKey: qk.genres(all),
    queryFn: async () => (await unwrap(client.api.genres.$get({ query: all ? { all: "1" } : {} }))).genres,
  });
}
