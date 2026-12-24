"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { AdminUser } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** One user. The detail page fills this entry from the server first. Needs `user:read`. */
export function useAdminUser(id: string) {
  return useQuery({
    queryKey: qk.admin.users.detail(id),
    queryFn: async () => (await unwrap(client.api.admin.users[":id"].$get({ param: { id } }))).user,
  });
}

/**
 * Shows the user a write returned, and refreshes the lists. A detail request that started before the write is
 * cancelled first: its older answer would land on top.
 */
export async function applyUser(qc: QueryClient, user: AdminUser): Promise<void> {
  const key = qk.admin.users.detail(user.id);
  await qc.cancelQueries({ queryKey: key });
  qc.setQueryData<AdminUser>(key, user);
  void qc.invalidateQueries({ queryKey: ["admin", "users"] });
}
