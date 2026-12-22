import { z } from "zod";

export const startImportBody = z.object({
  externalId: z.string().min(1),
  copyToStorage: z.boolean().default(false),
});
export type StartImportBody = z.infer<typeof startImportBody>;
