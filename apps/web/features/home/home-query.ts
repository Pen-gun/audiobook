import { apiQuery } from "@/lib/api-query";
import type { HomeData } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

/** `GET /api/home`: read by the server prefetch and by `useHome`. */
export const homeQuery = apiQuery<HomeData>(qk.home, "/api/home");
