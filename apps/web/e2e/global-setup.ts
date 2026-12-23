import { execSync } from "node:child_process";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "../../..");

export default function globalSetup() {
  try {
    execSync("pnpm --filter @audiobook/api e2e:users", {
      cwd: repoRoot,
      stdio: "inherit",
      timeout: 60_000,
      env: { ...process.env, E2E_ALLOW_FIXTURES: "1" },
    });
  } catch (error) {
    // CI must have the fixtures. Locally a down database should not block specs that never sign in.
    if (process.env.CI) throw error;
    console.warn(
      "\n[e2e] WARNING: could not create the e2e fixture users (is the database up? is DATABASE_URL local?).\n" +
        "[e2e] Continuing: specs that sign in will fail or skip; smoke, design and layout still run.\n",
    );
  }

  // Make SUPER_ADMIN_* (used by E2E_USERS.admin) visible; never override existing values.
  try {
    process.loadEnvFile(path.join(repoRoot, "apps/api/.env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}
