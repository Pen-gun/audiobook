import {
  type AdminRole,
  PERMISSION_DESCRIPTIONS,
  PERMISSIONS,
  type PermissionContext,
  type PermissionInfo,
  type PermissionKey,
  type RoleBody,
  hasPermission,
} from "@audiobook/shared";
import { Prisma } from "#generated/prisma/client";
import { prisma } from "#src/lib/prisma-helper";
import { slugify } from "#src/lib/slug";

export class RoleServiceError extends Error {
  constructor(
    public status: 403 | 404 | 409,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const roleSelect = {
  id: true,
  key: true,
  name: true,
  isSystem: true,
  permissions: { select: { permission: { select: { key: true } } } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleSelect;

function toRole(r: Prisma.RoleGetPayload<{ select: typeof roleSelect }>): AdminRole {
  return {
    id: r.id,
    key: r.key,
    name: r.name,
    isSystem: r.isSystem,
    permissionKeys: r.permissions.map((p) => p.permission.key as PermissionKey).sort(),
    userCount: r._count.users,
  };
}
export type { AdminRole } from "@audiobook/shared";

const exists = () => new RoleServiceError(409, "ROLE_EXISTS", "A role with this name already exists");
const notFound = () => new RoleServiceError(404, "ROLE_NOT_FOUND", "Role not found");

export function listPermissions(): PermissionInfo[] {
  return PERMISSIONS.map((key) => ({ key, description: PERMISSION_DESCRIPTIONS[key] }));
}

export async function listRoles(): Promise<AdminRole[]> {
  const rows = await prisma.role.findMany({ select: roleSelect });
  return rows
    .map(toRole)
    .sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name));
}

async function getRole(id: string): Promise<AdminRole> {
  const row = await prisma.role.findUnique({ where: { id }, select: roleSelect });
  if (!row) throw notFound();
  return toRole(row);
}

async function permissionIds(tx: Prisma.TransactionClient, keys: PermissionKey[]) {
  const rows = await tx.permission.findMany({ where: { key: { in: [...new Set(keys)] } }, select: { id: true } });
  return rows.map((r) => r.id);
}

/**
 * Row-locks roles for the rest of the transaction (in id order, so two transactions never
 * deadlock), serialising permission edits against role assignments that check them.
 */
export async function lockRoles(tx: Prisma.TransactionClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM "Role" WHERE id IN (${Prisma.join([...ids].sort())}) ORDER BY id FOR UPDATE`;
}

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Nobody hands out a permission they do not have, so `role:manage` alone does not lead to the others. */
function assertCanGrant(actor: PermissionContext, added: PermissionKey[]) {
  if (added.some((key) => !hasPermission(actor, key)))
    throw new RoleServiceError(403, "CANNOT_GRANT", "You can only give permissions you have yourself");
}

export async function createRole(actor: PermissionContext, body: RoleBody): Promise<AdminRole> {
  assertCanGrant(actor, body.permissionKeys);
  const key = slugify(body.name) || "role";
  try {
    const id = await prisma.$transaction(async (tx) => {
      if (await tx.role.findFirst({ where: { OR: [{ key }, { name: body.name }] }, select: { id: true } }))
        throw exists();
      const role = await tx.role.create({ data: { key, name: body.name } });
      const ids = await permissionIds(tx, body.permissionKeys);
      await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: role.id, permissionId })) });
      return role.id;
    });
    return await getRole(id);
  } catch (e) {
    if (isUnique(e)) throw exists();
    throw e;
  }
}

export async function updateRole(
  actor: PermissionContext,
  id: string,
  body: Partial<RoleBody>,
): Promise<AdminRole> {
  try {
    await prisma.$transaction(async (tx) => {
      // Lock the role first: the "already had it" set below must not be a stale snapshot
      // that a concurrent update has since stripped.
      await lockRoles(tx, [id]);
      const role = await tx.role.findUnique({ where: { id }, select: roleSelect });
      if (!role) throw notFound();
      const renaming = body.name !== undefined && body.name !== role.name;
      if (renaming) {
        if (role.isSystem) throw new RoleServiceError(409, "SYSTEM_ROLE", "System roles cannot be renamed");
        if (await tx.role.findFirst({ where: { name: body.name, NOT: { id } }, select: { id: true } }))
          throw exists();
        await tx.role.update({ where: { id }, data: { name: body.name } });
      }
      if (body.permissionKeys) {
        // What the role already has may stay, whoever saves it.
        const current = new Set<string>(role.permissions.map((p) => p.permission.key));
        const added = body.permissionKeys.filter((key) => !current.has(key));
        // Every new account gets the built-in role.
        if (role.isSystem && added.includes("role:manage"))
          throw new RoleServiceError(409, "SYSTEM_ROLE", "Built-in roles cannot manage roles");
        assertCanGrant(actor, added);
        const ids = await permissionIds(tx, body.permissionKeys);
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: id, permissionId })) });
      }
    });
  } catch (e) {
    if (isUnique(e)) throw exists();
    throw e;
  }
  return getRole(id);
}

export async function deleteRole(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { id } });
    if (!role) throw notFound();
    if (role.isSystem) throw new RoleServiceError(409, "SYSTEM_ROLE", "System roles cannot be deleted");
    await tx.userRole.deleteMany({ where: { roleId: id } });
    await tx.role.delete({ where: { id } });
  });
}
