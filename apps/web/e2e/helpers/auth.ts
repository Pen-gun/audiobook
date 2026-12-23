import type { Page } from "@playwright/test";
import { API_URL } from "../../lib/env";

export async function isApiReachable(page: Page): Promise<boolean> {
  try {
    await page.request.get(`${API_URL}/api/me`, { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Signs in through the API so the session cookie lands in the browser context.
 * Swap for the real /sign-in form once P5 exists.
 */
export async function signInAs(page: Page, user: { email: string; password: string }): Promise<void> {
  let res;
  try {
    res = await page.request.post(`${API_URL}/api/auth/sign-in/email`, {
      headers: { Origin: "http://localhost:3001" },
      data: { email: user.email, password: user.password },
    });
  } catch {
    throw new Error(`API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`);
  }
  if (!res.ok()) {
    throw new Error(`signInAs(${user.email}) failed: ${res.status()} ${await res.text()}`);
  }
}
