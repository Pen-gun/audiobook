import { queryOptions, type DataTag, type QueryKey } from "@tanstack/react-query";

/**
 * One GET endpoint read through TanStack Query: its key, its API path and its data type, defined together.
 * The server prefetch and the client hook both take this, so a key that points at another path or type
 * cannot compile. Plain module: import it from server and client code alike.
 */
export type ApiQuery<T> = { readonly queryKey: DataTag<QueryKey, T>; readonly path: string };

export function apiQuery<T>(queryKey: QueryKey, path: string): ApiQuery<T> {
  return { queryKey: queryKey as DataTag<QueryKey, T>, path };
}

/** Client options for an `ApiQuery`: the fetcher must resolve to the definition's data type. */
export function apiQueryOptions<T>(query: ApiQuery<T>, queryFn: () => Promise<T>) {
  return queryOptions({ queryKey: query.queryKey, queryFn });
}
