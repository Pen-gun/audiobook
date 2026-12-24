import "server-only";
import { dehydrate, QueryClient, type DehydratedState } from "@tanstack/react-query";
import type { ApiQuery } from "../api-query";
import { serverFetchApi } from "./fetch-api";

/**
 * Prefetches one API query into a per-request QueryClient and returns the state for `<HydrationBoundary>`.
 * Never throws, and a failed fetch is not dehydrated (dehydrate keeps successful queries only), so the
 * client fetches and retries on its own. serverFetchApi forwards the request's cookies and never caches.
 */
export async function prefetchDehydrated<T>(query: ApiQuery<T>): Promise<DehydratedState> {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await qc.prefetchQuery({ queryKey: query.queryKey, queryFn: () => serverFetchApi<T>(query.path) });
  return dehydrate(qc);
}
