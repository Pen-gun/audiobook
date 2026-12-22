import { PERMISSION_DESCRIPTIONS, PERMISSIONS, SEED_ROLES } from "@audiobook/shared";
import type { PrismaClient } from "#generated/prisma/client";

/**
 * Upserts every permission key and every seed role with its permissions.
 * Idempotent. A role's permissions are written only when the role is first
 * created, so edits a super admin makes later survive a re-run.
 */
export async function seedAccessControl(prisma: PrismaClient): Promise<void> {
  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: { description: PERMISSION_DESCRIPTIONS[key] },
      create: { key, description: PERMISSION_DESCRIPTIONS[key] },
    });
  }

  const permissions = await prisma.permission.findMany();
  const idByKey = new Map(permissions.map((p) => [p.key, p.id]));

  for (const seed of SEED_ROLES) {
    const existing = await prisma.role.findUnique({ where: { key: seed.key } });
    if (existing) {
      // Keep admin-edited permissions; only make sure the system flag holds.
      await prisma.role.update({
        where: { key: seed.key },
        data: { isSystem: seed.isSystem },
      });
      continue;
    }
    await prisma.role.create({
      data: {
        key: seed.key,
        name: seed.name,
        isSystem: seed.isSystem,
        permissions: {
          create: seed.permissions.map((key) => ({ permissionId: idByKey.get(key)! })),
        },
      },
    });
  }
}
