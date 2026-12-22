import type { PermissionContext, PermissionKey } from "@audiobook/shared";
import { prisma } from "#src/lib/prisma-helper";

export async function resolvePermissionContext(
  userId: string,
  isSuperAdmin: boolean,
): Promise<PermissionContext> {
  const rows = await prisma.rolePermission.findMany({
    where: { role: { users: { some: { userId } } } },
    select: { permission: { select: { key: true } } },
  });
  return {
    userId,
    isSuperAdmin,
    permissions: new Set(rows.map((r) => r.permission.key as PermissionKey)),
  };
}
