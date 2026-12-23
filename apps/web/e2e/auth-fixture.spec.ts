import { expect, test } from "@playwright/test";
import { API_URL } from "../lib/env";
import { isApiReachable, signInAs } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

test("signInAs listener yields a session", async ({ page }) => {
  test.skip(!(await isApiReachable(page)), `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`);
  await signInAs(page, E2E_USERS.listener);
  const res = await page.request.get(`${API_URL}/api/me`);
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.data.user.email).toBe(E2E_USERS.listener.email);
});
