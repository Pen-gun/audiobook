import { z } from "zod";

export const upsertProgressBody = z.object({
  chapterId: z.string().min(1, "chapterId is required"),
  positionSec: z.number().int("positionSec must be an integer").min(0, "positionSec must be >= 0"),
});
export type UpsertProgressBody = z.infer<typeof upsertProgressBody>;
