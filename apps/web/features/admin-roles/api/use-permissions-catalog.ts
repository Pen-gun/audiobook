"use client";

import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** Every permission the API knows, with its description. Needs `role:manage`. */
export function usePermissionsCatalog() {
  return useQuery({
    queryKey: qk.admin.permissions,
    queryFn: async () => (await unwrap(client.api.admin.permissions.$get())).permissions,
  });
}
