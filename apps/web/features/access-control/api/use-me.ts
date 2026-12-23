"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-error";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

/** Fetches the current user. A 401 resolves to `null` (signed out), not an error. */
export async function meQueryFn(): Promise<Me | null> {
  try {
    return await unwrap(client.api.me.$get());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function useMe() {
  return useQuery<Me | null>({ queryKey: qk.me, queryFn: meQueryFn });
}
