"use client";

import { useQuery } from "@tanstack/react-query";
import { apiQueryOptions } from "@/lib/api-query";
import { homeQuery } from "../home-query";
import { fetchHome } from "./fetch-home";

/** The home page's rows. The server prefetches the same definition, so the first render already has data. */
export function useHome() {
  return useQuery(apiQueryOptions(homeQuery, fetchHome));
}
