"use client";

import type { BookStatus } from "@audiobook/shared";
import { createParser, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useMemo } from "react";
import { clean, Q_MAX } from "@/features/search/browse-query";
import { BOOK_STATUSES } from "../statuses";

export type AdminBooksParams = { q: string | null; status: BookStatus | null };

const parsers = {
  q: createParser<string>({ parse: (v) => clean(v, Q_MAX), serialize: (v) => v }),
  status: parseAsStringLiteral(BOOK_STATUSES),
};

/** The books list's search and status, held in the URL. An unknown status reads as "all statuses". */
export function useAdminBooksParams() {
  const [params, set] = useQueryStates(parsers);
  const setters = useMemo(
    () => ({
      /** Typing: replaces the history entry. */
      setQ: (q: string | null) => set({ q: clean(q, Q_MAX) }, { history: "replace" }),
      setStatus: (status: BookStatus | null) => set({ status }, { history: "push" }),
      clear: () => set({ q: null, status: null }, { history: "push" }),
    }),
    [set],
  );
  return [params as AdminBooksParams, setters] as const;
}
