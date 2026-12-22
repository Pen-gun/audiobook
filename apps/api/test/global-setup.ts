import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";
import { loadTestEnv } from "./load-env";

/**
 * Recreates the test database from scratch once per run: drop, create, then
 * apply every migration with `prisma migrate deploy`. Refuses to touch any
 * database whose name does not end in `_test`.
 */
export default async function setup(): Promise<void> {
  loadTestEnv();
  const url = new URL(process.env.DATABASE_URL!);
  const dbName = decodeURIComponent(url.pathname.slice(1));
  if (!/_test$/.test(dbName)) {
    throw new Error(`Refusing to reset non-test database "${dbName}"`);
  }

  const admin = new URL(url.toString());
  admin.pathname = "/postgres";
  admin.search = "";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const q = `"${dbName.replace(/"/g, '""')}"`;
    await client.query(`DROP DATABASE IF EXISTS ${q} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${q}`);
  } finally {
    await client.end();
  }

  execFileSync(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["exec", "prisma", "migrate", "deploy"],
    {
      cwd: resolve(import.meta.dirname, ".."),
      env: process.env,
      stdio: "pipe",
      shell: process.platform === "win32",
    },
  );
}
