import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";

const root = resolve(import.meta.dirname, "..");

/**
 * Loads apps/api/.env.test into process.env (test values always win over the
 * shell/dev environment). The committed file carries dummy `user:password`
 * credentials; to reuse a local dev Postgres whose credentials differ, the
 * test DATABASE_URL is rebuilt from TEST_DATABASE_URL, or else from the
 * credentials in the (gitignored) apps/api/.env with the database swapped to
 * `audiobook_test`.
 */
export function loadTestEnv(): void {
  const test = parse(readFileSync(resolve(root, ".env.test")));
  Object.assign(process.env, test);

  if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    return;
  }
  const devEnv = resolve(root, ".env");
  if (existsSync(devEnv)) {
    const dev = parse(readFileSync(devEnv)).DATABASE_URL;
    if (dev) {
      const url = new URL(dev);
      url.pathname = "/audiobook_test";
      process.env.DATABASE_URL = url.toString();
    }
  }
}
