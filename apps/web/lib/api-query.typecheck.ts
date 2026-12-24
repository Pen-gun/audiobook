import { apiQuery, apiQueryOptions } from "./api-query";
import type { ApiQuery } from "./api-query";
import { prefetchDehydrated } from "./server/prefetch";

// Compile-only: the fetcher must resolve to the definition's data type.
const books = apiQuery<{ title: string }[]>(["books"], "/api/books");
export const ok = apiQueryOptions(books, async () => [{ title: "x" }]);
// @ts-expect-error a fetcher of another type does not match the definition
export const wrong = apiQueryOptions(books, async () => 42);

// Compile-only: the prefetch takes the definition, not a loose key and path.
export const prefetch: (q: ApiQuery<{ title: string }[]>) => Promise<unknown> = prefetchDehydrated;
