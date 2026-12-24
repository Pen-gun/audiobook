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
 * Better Auth limits sign-in and sign-up to a few requests per 10 s, shared with every other spec.
 * Returns true after waiting out a 429 (so the caller can retry), false for any other response.
 */
export async function waitOutRateLimit(res: { status(): number; headers(): Record<string, string> }): Promise<boolean> {
  if (res.status() !== 429) return false;
  const retryAfter = Number(res.headers()["x-retry-after"]);
  await new Promise((r) => setTimeout(r, (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10) * 1000));
  return true;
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
  for (let attempt = 0; ; attempt++) {
    try {
      res = await request.post(`${API_URL}/api/auth/sign-in/email`, {
        headers: { Origin: new URL(baseURL).origin },
        data: { email: user.email, password: user.password },
      });
    } catch {
      throw new Error(`API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`);
    }
    if (attempt >= 4 || !(await waitOutRateLimit(res))) break;
  }
  if (!res.ok()) {
    throw new Error(`signInAs(${user.email}) failed: ${res.status()} ${await res.text()}`);
  }
}

/** Types the credentials into the real form and submits. A 429 is waited out and the form is resubmitted. */
export async function submitSignIn(page: Page, user: Credentials) {
  for (let attempt = 0; ; attempt++) {
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email") && r.request().method() === "POST"),
      page.getByRole("button", { name: "Sign in" }).click(),
    ]);
    if (attempt >= 4 || !(await waitOutRateLimit(res))) return res;
  }
}
