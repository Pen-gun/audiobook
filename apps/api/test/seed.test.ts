import { PERMISSIONS, SEED_ROLES } from "@audiobook/shared";
import { prisma } from "#src/lib/prisma-helper";
import { seedAccessControl } from "../prisma/seed/access-control";
import { resetDb } from "./helpers/db";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("access control seed", () => {
  it("seeds every permission and the system listener role", async () => {
    expect(await prisma.permission.count()).toBe(PERMISSIONS.length);
    const listener = await prisma.role.findUniqueOrThrow({ where: { key: "listener" } });
    expect(listener.isSystem).toBe(true);
  });

  it("seedAccessControl is idempotent", async () => {
    await seedAccessControl(prisma);
    expect(await prisma.role.count()).toBe(SEED_ROLES.length);
    expect(await prisma.permission.count()).toBe(PERMISSIONS.length);
  });

  it("moderator gets exactly its seed permissions", async () => {
    const seed = SEED_ROLES.find((r) => r.key === "moderator")!;
    const role = await prisma.role.findUniqueOrThrow({
      where: { key: "moderator" },
      include: { permissions: { include: { permission: true } } },
    });
    const actual = role.permissions.map((rp) => rp.permission.key).sort();
    expect(actual).toEqual([...seed.permissions].sort());
  });

  it("resetDb keeps the migration log", async () => {
    const rows = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM _prisma_migrations`;
    expect(Number(rows[0]!.n)).toBeGreaterThan(0);
  });
});
