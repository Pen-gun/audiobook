import { z } from "zod";

export const presignUploadBody = z.object({
  kind: z.enum(["cover", "audio"]),
  bookId: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});
export type PresignUploadBody = z.infer<typeof presignUploadBody>;
