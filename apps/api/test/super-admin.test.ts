import { auth } from "#src/lib/authHelper/auth";
import { prisma } from "#src/lib/prisma-helper";
import { ensureSuperAdmin } from "../prisma/seed/super-admin";
import { resetDb } from "./helpers/db";

const EMAIL = "root@example.test";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe("ensureSuperAdmin", () => {
  it("creates and promotes a new account", async () => {
    const u = await ensureSuperAdmin(prisma, EMAIL, "correct-password-1");
    expect(u.isSuperAdmin).toBe(true);
    expect(u.emailVerified).toBe(true);
  });

  it("refuses to promote a pre-registered account with a different password", async () => {
    await auth.api.signUpEmail({ body: { email: EMAIL, password: "attacker-password-1", name: "x" } });
    await expect(ensureSuperAdmin(prisma, EMAIL, "correct-password-1")).rejects.toThrow(
      /refusing to promote/,
    );
    const u = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(u.isSuperAdmin).toBe(false);
    expect(u.emailVerified).toBe(false);
  });

  it("promotes a pre-registered account when the password matches", async () => {
    await auth.api.signUpEmail({ body: { email: EMAIL, password: "correct-password-1", name: "x" } });
    const u = await ensureSuperAdmin(prisma, EMAIL, "correct-password-1");
    expect(u.isSuperAdmin).toBe(true);
  });

  it("is a no-op for an existing super admin, even with a different password", async () => {
    await ensureSuperAdmin(prisma, EMAIL, "correct-password-1");
    const u = await ensureSuperAdmin(prisma, EMAIL, "something-else-123");
    expect(u.isSuperAdmin).toBe(true);
  });
});
