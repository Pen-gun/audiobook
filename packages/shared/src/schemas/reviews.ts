import { z } from "zod";

export const upsertReviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().max(2000).optional(),
});
export type UpsertReviewBody = z.infer<typeof upsertReviewBody>;
