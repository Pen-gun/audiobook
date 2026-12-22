import { prisma } from "#src/lib/prisma-helper";
import { seedAccessControl } from "../../prisma/seed/access-control";

/** Truncates every public table (except Prisma's migration log) and re-seeds roles/permissions. */
export async function resetDb(): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) {
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  await seedAccessControl(prisma);
}
