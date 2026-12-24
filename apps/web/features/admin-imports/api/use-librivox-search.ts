"use client";

import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/**
 * Searches LibriVox for `q`; idle without one. Every request goes to an outside service, so it runs only when
 * asked: results never go stale, and neither a failure nor a reconnect repeats the request.
 */
export function useLibrivoxSearch(q: string | null) {
  return useQuery({
    queryKey: qk.admin.librivox(q),
    queryFn: async ({ signal }) =>
      (await unwrap(client.api.admin.imports.search.$get({ query: { q: q ?? "" } }, { init: { signal } }))).results,
    enabled: q !== null,
    staleTime: Infinity,
    retry: false,
    refetchOnReconnect: false,
  });
}
