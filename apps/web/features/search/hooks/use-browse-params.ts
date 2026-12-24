"use client";

import { createParser, parseAsStringLiteral, useQueryStates, type Options } from "nuqs";
import { useMemo } from "react";
import { LANGUAGE_CODES, type LanguageCode } from "@/lib/languages";
import { clean, LENGTHS, Q_MAX, SORTS, type BrowseParams, type Length, type Sort } from "../browse-query";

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
