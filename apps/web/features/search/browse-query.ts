import type { BookListQuery } from "@audiobook/shared";
import type { LanguageCode } from "@/lib/languages";

// Types only come from @audiobook/shared: its runtime (zod schemas, permissions) stays out of the client bundle.
export type Length = NonNullable<BookListQuery["length"]>;
export type Sort = NonNullable<BookListQuery["sort"]>;

/** Lists every member of `T`: leaving one out, or adding one `T` lacks, fails to compile. */
function allOf<T extends string>() {
  return <const A extends readonly T[]>(values: A & ([Exclude<T, A[number]>] extends [never] ? unknown : never)) =>
    values as readonly T[];
}

export const LENGTHS = allOf<Length>()(["short", "medium", "long"]);
export const SORTS = allOf<Sort>()(["relevance", "newest", "top_rated"]);

export const Q_MAX = 200;
export const PAGE_SIZE = 24;

export type BrowseParams = {
  q: string | null;
  genre: string | null;
  language: LanguageCode | null;
  length: Length | null;
  sort: Sort | null;
};

/** Trimmed, capped, and an empty string is absent. */
export function clean(value: string | null, max?: number): string | null {
  const text = value?.trim().slice(0, max).trim();
  return text ? text : null;
}

/** What the results are ordered by: relevance only makes sense with a query, so without one it is newest. */
export function effectiveSort(p: BrowseParams): Sort {
  if (p.sort === "relevance") return p.q ? "relevance" : "newest";
  return p.sort ?? (p.q ? "relevance" : "newest");
}

/** Query string for `GET /api/books`. Nulls are dropped and `sort` is sent only when it is explicit and meaningful. */
export function toApiQuery(p: BrowseParams, cursor?: string): Record<string, string> {
  const sort = p.sort === "relevance" && !p.q ? null : p.sort;
  const entries: [string, string | null | undefined][] = [
    ["q", p.q],
    ["genre", p.genre],
    ["language", p.language],
    ["length", p.length],
    ["sort", sort],
    ["cursor", cursor],
  ];
  return {
    ...Object.fromEntries(entries.filter((e): e is [string, string] => Boolean(e[1]))),
    limit: String(PAGE_SIZE),
  };
}
