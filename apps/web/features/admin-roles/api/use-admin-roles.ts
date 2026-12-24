"use client";

import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** Every role with its permissions and user count. Needs `role:manage`: pass `enabled` false without it. */
export function useAdminRoles(enabled: boolean) {
  return useQuery({
    queryKey: qk.admin.roles,
    queryFn: async () => (await unwrap(client.api.admin.roles.$get())).roles,
    enabled,
  });
}
