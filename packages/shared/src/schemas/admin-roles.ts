import { z } from "zod";
import { PERMISSIONS } from "../access/permissions.js";

export const roleBody = z.object({
  name: z.string().trim().min(1).max(50),
  permissionKeys: z.array(z.enum(PERMISSIONS)),
});
export type RoleBody = z.infer<typeof roleBody>;
