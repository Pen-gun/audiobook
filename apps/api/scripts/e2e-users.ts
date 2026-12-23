/**
 * Test-only: creates the fixture accounts Playwright signs in as. Idempotent.
 * Refuses to run in production. Run: pnpm --filter @audiobook/api e2e:users
 */
import "dotenv/config";
import { auth } from "#src/lib/authHelper/auth";
import { prisma } from "#src/lib/prisma-helper";

if (process.env.NODE_ENV === "production") {
  console.error("e2e-users: refusing to run with NODE_ENV=production");
  process.exit(1);
}
// Never send real verification mail for fixture accounts (email.ts logs instead).
process.env.RESEND_API_KEY = "";

const PASSWORD = "listen-e2e-123";

type Fixture = {
  email: string;
  name: string;
  verified: boolean;
  banned?: boolean;
  extraRoles?: string[];
};

const FIXTURES: Fixture[] = [
  { email: "listener@e2e.test", name: "Ada Listener", verified: true },
  { email: "unverified@e2e.test", name: "Una Verified", verified: false },
  { email: "moderator@e2e.test", name: "Mo Derator", verified: true, extraRoles: ["moderator"] },
  { email: "banned@e2e.test", name: "Ban Ned", verified: true, banned: true },
];

async function ensure(f: Fixture): Promise<boolean> {
  let created = false;
  let user = await prisma.user.findUnique({ where: { email: f.email } });
  if (!user) {
    await auth.api.signUpEmail({ body: { email: f.email, password: PASSWORD, name: f.name } });
    user = await prisma.user.findUniqueOrThrow({ where: { email: f.email } });
    created = true;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: f.verified,
      bannedAt: f.banned ? (user.bannedAt ?? new Date()) : null,
    },
  });

  // The signup hook attaches "listener", but a pre-existing row may lack it.
  for (const key of ["listener", ...(f.extraRoles ?? [])]) {
    const role = await prisma.role.findUnique({ where: { key } });
    if (!role) throw new Error(`Role "${key}" missing; run the seed first (pnpm --filter @audiobook/api db:seed)`);
    await prisma.userRole.createMany({ data: [{ userId: user.id, roleId: role.id }], skipDuplicates: true });
  }
  return created;
}

async function main() {
  let createdCount = 0;
  for (const f of FIXTURES) {
    const created = await ensure(f);
    if (created) createdCount++;
    console.log(`  e2e user ${f.email}: ${created ? "created" : "exists"}`);
  }
  console.log(`e2e users ready (${createdCount} created)`);
}

main()
  .catch((error) => {
    console.error("e2e-users failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
