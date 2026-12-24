import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { authFile } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";

// The session comes from the `setup` project (auth.setup.ts), not a fresh sign-in per test.
test.use({ storageState: authFile("unverified") });

test("verify banner shows for unverified user and stays dismissed after reload", async ({ page }) => {
  await skipUnlessApi(page);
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
