"use client";

import type { BookListQuery } from "@audiobook/shared";
import { createParser, parseAsStringLiteral, useQueryStates, type Options } from "nuqs";
import { useMemo } from "react";
import { LANGUAGE_CODES, type LanguageCode } from "@/lib/languages";

type Length = NonNullable<BookListQuery["length"]>;
type Sort = NonNullable<BookListQuery["sort"]>;

// Types only come from @audiobook/shared: its runtime (zod schemas, permissions) stays out of the client bundle.
const LENGTHS: readonly Length[] = ["short", "medium", "long"];
const SORTS: readonly Sort[] = ["relevance", "newest", "top_rated"];

const Q_MAX = 200;
export const PAGE_SIZE = 24;

export type BrowseParams = {
  q: string | null;
  genre: string | null;
  language: LanguageCode | null;
  length: Length | null;
  sort: Sort | null;
};

/** Trimmed, capped, and an empty string is absent. */
function clean(value: string | null, max?: number): string | null {
  const text = value?.trim().slice(0, max).trim();
  return text ? text : null;
}

const text = (max?: number) =>
  createParser<string>({
    parse: (v) => clean(v, max),
    serialize: (v) => v,
  });

const parsers = {
  q: text(Q_MAX),
  genre: text(),
  language: parseAsStringLiteral(LANGUAGE_CODES),
  length: parseAsStringLiteral(LENGTHS),
  sort: parseAsStringLiteral(SORTS),
};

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

export type BrowseSetters = {
  /** Typing: replaces the current history entry. Pass `limitUrlUpdates` to delay the URL write. */
  setQ: (value: string | null, options?: Options) => Promise<URLSearchParams>;
  setGenre: (value: string | null, options?: Options) => Promise<URLSearchParams>;
  setLanguage: (value: LanguageCode | null, options?: Options) => Promise<URLSearchParams>;
  setLength: (value: Length | null, options?: Options) => Promise<URLSearchParams>;
  setSort: (value: Sort | null, options?: Options) => Promise<URLSearchParams>;
  /** Clears q, every filter and the sort in one history entry. */
  clearAll: (options?: Options) => Promise<URLSearchParams>;
};

/**
 * Browse filters held in the URL. Filter changes push history; typing (`setQ`) replaces it. Every setter takes
 * nuqs options as a last argument to override that. Unknown or empty values read as absent.
 */
export function useBrowseParams(): [BrowseParams, BrowseSetters] {
  const [params, set] = useQueryStates(parsers);
  const setters = useMemo<BrowseSetters>(() => {
    const push: Options = { history: "push" };
    return {
      setQ: (v, o) => set({ q: clean(v, Q_MAX) }, { history: "replace", ...o }),
      setGenre: (v, o) => set({ genre: clean(v) }, { ...push, ...o }),
      setLanguage: (v, o) => set({ language: v }, { ...push, ...o }),
      setLength: (v, o) => set({ length: v }, { ...push, ...o }),
      setSort: (v, o) => set({ sort: v }, { ...push, ...o }),
      clearAll: (o) => set({ q: null, genre: null, language: null, length: null, sort: null }, { ...push, ...o }),
    };
  }, [set]);
  return [params, setters];
}
