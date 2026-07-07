import { z } from "zod";

export const upsertProgressSchema = z.object({
  chapterId: z.string().min(1, "chapterId is required"),
  positionSec: z
    .number()
    .int("positionSec must be an integer")
    .min(0, "positionSec must be >= 0")
    .default(0),
});

export type UpsertProgressInput = z.infer<typeof upsertProgressSchema>;
