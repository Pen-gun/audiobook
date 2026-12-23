/**
 * Safety checks for scripts/e2e-users.ts. Pure and import-free, so the script can run it
 * before loading anything that connects to the database.
 */

// `localhost`/`127.0.0.1` for a local Postgres, `database` for the docker-compose service name.
const ALLOWED_DB_HOSTS = new Set(["localhost", "127.0.0.1", "database"]);

type Env = Record<string, string | undefined>;

/** Returns why the fixture script must not run, or null when it may. */
export function fixtureGuardError(env: Env): string | null {
  if (env.E2E_ALLOW_FIXTURES !== "1") {
    return "set E2E_ALLOW_FIXTURES=1 to confirm you want to write fixture accounts (Playwright global setup does this)";
  }
  if (env.NODE_ENV === "production") return "refusing to run with NODE_ENV=production";

  if (!env.DATABASE_URL) return "DATABASE_URL is not set";
  let host: string;
  try {
    host = new URL(env.DATABASE_URL).hostname;
  } catch {
    return "DATABASE_URL is not a valid URL";
  }
  if (!ALLOWED_DB_HOSTS.has(host)) {
    return `refusing to touch database host "${host}"; allowed hosts: ${[...ALLOWED_DB_HOSTS].join(", ")}`;
  }
  return null;
}
