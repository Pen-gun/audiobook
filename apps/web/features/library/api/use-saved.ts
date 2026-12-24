"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";

export function savedOptions(bookId: string) {
  return queryOptions({
    queryKey: qk.library.saved(bookId),
    queryFn: () => unwrap<{ saved: boolean }>(client.api.library[":bookId"].$get({ param: { bookId } })),
  });
}

/** Whether the signed-in user saved this book. Pass `enabled` only for a signed-in user. */
export function useSaved(bookId: string, enabled: boolean) {
  return useQuery({ ...savedOptions(bookId), enabled });
}
