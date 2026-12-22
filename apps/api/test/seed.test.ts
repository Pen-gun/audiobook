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

describe("progress vs chapter delete", () => {
  it("rejects deleting a chapter that a Progress row references", async () => {
    const user = await prisma.user.create({ data: { id: "u1", name: "U", email: "u1@example.test" } });
    const book = await prisma.book.create({
      data: {
        slug: "b", title: "B", authorName: "A", ownerId: user.id,
        chapters: { create: [{ title: "c1", order: 1, durationSec: 10 }] },
      },
      include: { chapters: true },
    });
    const chapter = book.chapters[0]!;
    await prisma.progress.create({
      data: { userId: user.id, bookId: book.id, chapterId: chapter.id, positionSec: 5 },
    });
    await expect(prisma.chapter.delete({ where: { id: chapter.id } })).rejects.toThrow();
    expect(await prisma.progress.count({ where: { userId: user.id } })).toBe(1);
  });
});

describe("demo books seed", () => {
  it("running it twice with progress on a demo book succeeds and keeps the progress", async () => {
    const { seedDemoBooks, seedGenres } = await import("../prisma/seed/demo-books");
    const owner = await prisma.user.create({ data: { id: "owner", name: "O", email: "owner@example.test" } });
    const listener = await prisma.user.create({ data: { id: "l1", name: "L", email: "l1@example.test" } });
    await seedGenres(prisma);
    await seedDemoBooks(prisma, owner.id);

    const book = await prisma.book.findUniqueOrThrow({ where: { slug: "harbor-lights" }, include: { chapters: true } });
    await prisma.progress.create({
      data: { userId: listener.id, bookId: book.id, chapterId: book.chapters[0]!.id, positionSec: 42 },
    });

    await seedGenres(prisma);
    await seedDemoBooks(prisma, owner.id);
    const progress = await prisma.progress.findMany({ where: { userId: listener.id } });
    expect(progress).toHaveLength(1);
    expect(progress[0]).toMatchObject({ bookId: book.id, positionSec: 42 });
    expect(await prisma.book.count({ where: { slug: "harbor-lights" } })).toBe(1);
  });

  it("skips demo books in production unless SEED_DEMO=1", async () => {
    const { shouldSeedDemo } = await import("../prisma/seed/demo-books");
    expect(shouldSeedDemo({ NODE_ENV: "production" })).toBe(false);
    expect(shouldSeedDemo({ NODE_ENV: "production", SEED_DEMO: "1" })).toBe(true);
    expect(shouldSeedDemo({ NODE_ENV: "development" })).toBe(true);
    expect(shouldSeedDemo({})).toBe(true);
  });
});
