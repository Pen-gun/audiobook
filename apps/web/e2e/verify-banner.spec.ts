import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { API_URL } from "../lib/env";
import { isApiReachable, signInAs } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

test("verify banner shows for unverified user and stays dismissed after reload", async ({ page }) => {
  test.skip(!(await isApiReachable(page)), `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`);
  await signInAs(page, E2E_USERS.unverified);
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Email verification" });
  await expect(banner.getByText("Verify your email to start listening.")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.locator("#main")).toBeVisible();
  await expect(banner).toBeHidden();
});
