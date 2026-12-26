import {
  type AdminUser,
  type Paginated,
  type PermissionContext,
  type PermissionKey,
  decodeCursor,
  encodeCursor,
  hasPermission,
} from "@audiobook/shared";
import type { Prisma } from "#generated/prisma/client";
import { lockRoles } from "#src/features/admin-roles/service";
import { prisma } from "#src/lib/prisma-helper";

export class UserServiceError extends Error {
  constructor(
    public status: 400 | 403 | 404,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const userSelect = {
  id: true,
  name: true,
  email: true,
  image: true,
  emailVerified: true,
  isSuperAdmin: true,
  bannedAt: true,
  createdAt: true,
  roles: { select: { role: { select: { id: true, key: true, name: true } } } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toItem({ roles, ...u }: UserRow): AdminUser {
  return {
    ...u,
    bannedAt: u.bannedAt ? u.bannedAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    roles: roles.map((r) => r.role).sort((a, b) => a.key.localeCompare(b.key)),
  };
}
export type { AdminUser } from "@audiobook/shared";

export async function listUsers(opts: { q?: string; cursor?: string; limit: number }): Promise<Paginated<AdminUser>> {
  const offset = decodeCursor(opts.cursor);
  const q = opts.q?.trim();
  const rows = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        }
      : {},
    select: userSelect,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: offset,
    take: opts.limit + 1,
  });
  const hasMore = rows.length > opts.limit;
  return {
    items: rows.slice(0, opts.limit).map(toItem),
    nextCursor: hasMore ? encodeCursor(offset + opts.limit) : null,
  };
}

export async function getUser(id: string): Promise<AdminUser | null> {
  const row = await prisma.user.findUnique({ where: { id }, select: userSelect });
  return row ? toItem(row) : null;
}

const notFound = () => new UserServiceError(404, "USER_NOT_FOUND", "User not found");

/** Replaces the user's roles. A role they did not have may only bring permissions the actor has too. */
export async function setUserRoles(
  actor: PermissionContext,
  userId: string,
  roleIds: string[],
): Promise<AdminUser> {
  const ids = [...new Set(roleIds)];
  await prisma.$transaction(async (tx) => {
    if (!(await tx.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw notFound();
    // Hold the roles while their permissions are checked, so a concurrent role edit
    // cannot add permissions between the check and the assignment.
    await lockRoles(tx, ids);
    const found = await tx.role.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new UserServiceError(400, "UNKNOWN_ROLE", "One or more roles do not exist");
    const brought = await tx.permission.findMany({
      where: { roles: { some: { role: { id: { in: ids }, users: { none: { userId } } } } } },
      select: { key: true },
    });
    if (brought.some((p) => !hasPermission(actor, p.key as PermissionKey)))
      throw new UserServiceError(403, "CANNOT_GRANT", "You can only give roles whose permissions you have yourself");
    await tx.userRole.deleteMany({ where: { userId } });
    await tx.userRole.createMany({ data: ids.map((roleId) => ({ userId, roleId })) });
  });
  return (await getUser(userId)) as AdminUser;
}

export async function banUser(actorId: string, userId: string): Promise<AdminUser> {
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, isSuperAdmin: true } });
  if (!target) throw notFound();
  if (target.id === actorId || target.isSuperAdmin)
    throw new UserServiceError(403, "CANNOT_BAN", "This user cannot be banned");
  // Only stamp an unbanned user: a re-ban keeps the original "when".
  await prisma.$transaction([
    prisma.user.updateMany({ where: { id: userId, bannedAt: null }, data: { bannedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
  return (await getUser(userId)) as AdminUser;
}

export async function unbanUser(userId: string): Promise<AdminUser> {
  if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) throw notFound();
  await prisma.user.update({ where: { id: userId }, data: { bannedAt: null } });
  return (await getUser(userId)) as AdminUser;
}
