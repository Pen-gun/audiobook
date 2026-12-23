import path from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import { API_URL } from "../../lib/env";

export type Credentials = { email: string; password: string };

/** Where the `setup` project saves a signed-in session for a fixture user. */
export const authFile = (name: string) => path.join(__dirname, "..", ".auth", `${name}.json`);

export const EMPTY_STORAGE_STATE = { cookies: [], origins: [] };

export async function isApiReachable(source: Page | APIRequestContext): Promise<boolean> {
  const request = "request" in source ? source.request : source;
  try {
    await request.get(`${API_URL}/api/me`, { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Signs in through the API so the session cookie lands in the request context (and so in any
 * browser context built from its storage state). `baseURL` is the web app's URL: Better Auth
 * checks the Origin header against its trusted origins.
 */
export async function signInAs(
  target: Page | APIRequestContext,
  user: Credentials,
  baseURL: string,
): Promise<void> {
  const request = "request" in target ? target.request : target;
  let res;
  try {
    res = await request.post(`${API_URL}/api/auth/sign-in/email`, {
      headers: { Origin: new URL(baseURL).origin },
      data: { email: user.email, password: user.password },
    });
  } catch {
    throw new Error(`API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`);
  }
  if (!res.ok()) {
    throw new Error(`signInAs(${user.email}) failed: ${res.status()} ${await res.text()}`);
  }
}
