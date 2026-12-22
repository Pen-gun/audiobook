import { z } from "zod";
import { paginationQuery } from "../pagination.js";

export const libraryQuery = paginationQuery.extend({
  shelf: z.enum(["saved", "in_progress", "finished"]),
});
export type LibraryQuery = z.infer<typeof libraryQuery>;
