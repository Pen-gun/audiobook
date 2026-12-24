import { expect, test } from "@playwright/test";
import { API_URL } from "../lib/env";
import { authFile } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { E2E_USERS } from "./helpers/users";

// The session comes from the `setup` project (auth.setup.ts), not a fresh sign-in per test.
test.use({ storageState: authFile("listener") });

test("the saved listener session is valid", async ({ page }) => {
  await skipUnlessApi(page);
  const res = await page.request.get(`${API_URL}/api/me`);
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.data.user.email).toBe(E2E_USERS.listener.email);
});
