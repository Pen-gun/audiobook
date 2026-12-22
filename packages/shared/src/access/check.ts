import type { PermissionKey } from "./permissions.js";

export type PermissionContext = {
  userId: string;
  isSuperAdmin: boolean;
  permissions: ReadonlySet<PermissionKey>;
};

export function hasPermission(ctx: PermissionContext, key: PermissionKey): boolean {
  return ctx.isSuperAdmin || ctx.permissions.has(key);
}

export function hasAnyPermission(ctx: PermissionContext, keys: PermissionKey[]): boolean {
  return keys.some((k) => hasPermission(ctx, k));
}

export function canOnResource(
  ctx: PermissionContext,
  action: "book:update" | "book:delete",
  ownerId: string,
): boolean {
  if (ctx.isSuperAdmin) return true;
  if (ctx.permissions.has(`${action}:any`)) return true;
  return ctx.permissions.has(`${action}:own`) && ownerId === ctx.userId;
}
