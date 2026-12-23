import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 800 } });

// /nope renders the (main) layout with a 404 body, so these checks do not need the API.
test("footer fits at 320px and is visible", async ({ page }) => {
  await page.goto("/nope");
  const footer = page.locator("footer");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toBeVisible();
  await expect(footer.getByRole("navigation", { name: "Footer" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(overflow).toBe(true);
});

test("footer has no axe violations", async ({ page }) => {
  await page.goto("/nope");
  await page.locator("footer").scrollIntoViewIfNeeded();
  // Drop the dev-only Next overlay; it does not exist in production builds.
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
