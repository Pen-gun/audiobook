import { z } from "zod";

/** Largest offset a cursor may carry; larger values are treated as invalid. */
export const MAX_CURSOR_OFFSET = 1_000_000;

export function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset })).toString("base64url");
}

export function decodeCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const o = parsed?.o;
    // Anything else (floats, unsafe or huge integers) is an invalid cursor: first page.
    return Number.isSafeInteger(o) && o >= 0 && o <= MAX_CURSOR_OFFSET ? o : 0;
  } catch {
    return 0;
  }
}

export const paginationQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;
