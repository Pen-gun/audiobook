import { z } from "zod";

export const setUserRolesBody = z.object({ roleIds: z.array(z.string()) });
export type SetUserRolesBody = z.infer<typeof setUserRolesBody>;
