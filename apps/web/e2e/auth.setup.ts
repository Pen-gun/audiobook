import fs from "node:fs";
import path from "node:path";
import { request as playwrightRequest, test as setup } from "@playwright/test";
import { API_URL } from "../lib/env";
import { authFile, EMPTY_STORAGE_STATE, isApiReachable, signInAs } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

// Signs each fixture user in once per run and saves the session, so specs reuse it through
// `test.use({ storageState })` instead of signing in again (the API rate-limits sign-ins).
// The banned fixture cannot sign in, so it has no state file.
const SIGNED_IN = ["listener", "unverified", "moderator", "admin"] as const;

setup("sign in fixture users", async ({ baseURL }) => {
  const api = await playwrightRequest.newContext();
  const reachable = await isApiReachable(api);
  await api.dispose();

  fs.mkdirSync(path.dirname(authFile("x")), { recursive: true });

  if (!reachable) {
    // Locally the auth specs skip themselves when the API is down; they still need a readable file.
    if (process.env.CI) throw new Error(`API not reachable at ${API_URL}; CI requires it for the auth specs`);
    for (const name of SIGNED_IN) fs.writeFileSync(authFile(name), JSON.stringify(EMPTY_STORAGE_STATE));
    console.warn(`[e2e] API not reachable at ${API_URL}: skipping fixture sign-in, auth specs will skip.`);
    return;
  }

  for (const name of SIGNED_IN) {
    let user;
    try {
      user = E2E_USERS[name];
    } catch (error) {
      // e.g. admin without SUPER_ADMIN_* in apps/api/.env
      if (process.env.CI) throw error;
      fs.writeFileSync(authFile(name), JSON.stringify(EMPTY_STORAGE_STATE));
      console.warn(`[e2e] no ${name} fixture: ${(error as Error).message}`);
      continue;
    }
    const context = await playwrightRequest.newContext();
    try {
      await signInAs(context, user, baseURL ?? "http://localhost:3001");
      await context.storageState({ path: authFile(name) });
    } finally {
      await context.dispose();
    }
  }
});
