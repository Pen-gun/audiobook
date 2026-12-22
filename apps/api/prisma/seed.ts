import "dotenv/config";
import { prisma } from "#src/lib/prisma-helper";
import { seedAccessControl } from "./seed/access-control";
import { seedDemoBooks, seedGenres, shouldSeedDemo } from "./seed/demo-books";
import { ensureSuperAdmin } from "./seed/super-admin";

async function main() {
  console.log("Seeding database...");

  await seedAccessControl(prisma);
  console.log("  access control seeded");

  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set to seed");
  }
  const admin = await ensureSuperAdmin(prisma, email, password);
  console.log(`  super admin: ${admin.email}`);

  console.log(`  ${await seedGenres(prisma)} genres`);

  if (shouldSeedDemo(process.env)) {
    const created = await seedDemoBooks(prisma, admin.id);
    console.log(created.length ? created.map((t) => `  demo: ${t}`).join("\n") : "  demo books already present");
  } else {
    console.log("  demo books skipped (NODE_ENV=production; set SEED_DEMO=1 to add them)");
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
