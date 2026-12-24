"use client";

import { useQuery } from "@tanstack/react-query";
import type { HomeData } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { fetchHome } from "./fetch-home";

/** The home page's rows. The server prefetches this key, so the first render already has data. */
export function useHome() {
  return useQuery<HomeData>({ queryKey: qk.home, queryFn: fetchHome });
}
