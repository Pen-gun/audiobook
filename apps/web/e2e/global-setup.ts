import { execSync } from "node:child_process";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "../../..");

export default function globalSetup() {
  execSync("pnpm --filter @audiobook/api e2e:users", { cwd: repoRoot, stdio: "inherit" });

  // Make SUPER_ADMIN_* (used by E2E_USERS.admin) visible; never override existing values.
  try {
    process.loadEnvFile(path.join(repoRoot, "apps/api/.env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}
