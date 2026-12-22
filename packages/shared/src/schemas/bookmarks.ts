import { z } from "zod";

export const createBookmarkBody = z.object({
  bookId: z.string().min(1),
  chapterId: z.string().min(1),
  positionSec: z.number().int().min(0),
  note: z.string().max(500).optional(),
});
export type CreateBookmarkBody = z.infer<typeof createBookmarkBody>;

export const updateBookmarkBody = z.object({
  note: z.string().max(500).nullable(),
});
export type UpdateBookmarkBody = z.infer<typeof updateBookmarkBody>;
