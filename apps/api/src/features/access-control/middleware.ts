import { type PermissionContext, type PermissionKey, hasAnyPermission } from "@audiobook/shared";
import { createMiddleware } from "hono/factory";
import { apiJson } from "#src/lib/apiHelper/api-response";
import { type AuthVariables, authMiddleware } from "#src/lib/authHelper/auth-middleware";
import { resolvePermissionContext } from "./service";

export type AccessVariables = AuthVariables & { access: PermissionContext };

/** Resolves the caller's permissions once per request. Must run after authMiddleware. */
export const accessMiddleware = createMiddleware<{ Variables: AccessVariables }>(async (c, next) => {
  if (!c.get("access")) {
    const { id, isSuperAdmin } = c.get("session").user;
    c.set("access", await resolvePermissionContext(id, isSuperAdmin));
  }
  await next();
});

const forbidden = (c: Parameters<typeof apiJson>[0]) =>
  apiJson(c, { error: "Forbidden", code: "FORBIDDEN" } as const, 403);

/** Allows the request when the caller holds any of `keys` (super admin always passes). */
export function requirePermission(...keys: PermissionKey[]) {
  return createMiddleware<{ Variables: AccessVariables }>(async (c, next) => {
    const res = await authMiddleware(c as never, async () => {});
    if (res) return res;
    await accessMiddleware(c, async () => {});
    if (!hasAnyPermission(c.get("access"), keys)) return forbidden(c);
    await next();
  });
}

export const requireSuperAdmin = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const res = await authMiddleware(c, async () => {});
  if (res) return res;
  if (!c.get("session").user.isSuperAdmin) return forbidden(c);
  await next();
});
