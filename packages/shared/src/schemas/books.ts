import { z } from "zod";
import { paginationQuery } from "../pagination.js";

/** short: < shortBelowSec; medium: shortBelowSec..longAboveSec inclusive; long: > longAboveSec. */
export const LENGTH_BUCKETS = { shortBelowSec: 10800, longAboveSec: 36000 } as const;

export const bookListQuery = paginationQuery.extend({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined)),
  genre: z.string().optional(),
  language: z.string().optional(),
  length: z.enum(["short", "medium", "long"]).optional(),
  // Omitted: "relevance" when q is present, else "newest" (resolved by the API).
  sort: z.enum(["relevance", "newest", "top_rated"]).optional(),
});
export type BookListQuery = z.infer<typeof bookListQuery>;
