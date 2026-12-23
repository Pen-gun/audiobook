import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("404 page", async ({ page }) => {
  const response = await page.goto("/nope");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
});

test("error boundary shows fallback and Try again recovers", async ({ page, context }) => {
  await context.addCookies([{ name: "e2e-throw", value: "1", url: "http://localhost:3001" }]);
  await page.goto("/e2e-fixtures/throw");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to home" })).toBeVisible();
  await context.clearCookies({ name: "e2e-throw" });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Recovered" })).toBeVisible();
});

test("focus moves to main on navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#main")).not.toBeFocused();
  await page.getByRole("link", { name: "Design system" }).click();
  await expect(page).toHaveURL(/\/dev\/design/);
  await expect(page.locator("#main")).toBeFocused();
});

test.describe("sign-up gate", () => {
  for (const [name, size] of [
    ["desktop", { width: 1280, height: 800 }],
    ["mobile sheet", { width: 390, height: 844 }],
  ] as const) {
    test(`axe is clean with the gate open (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.route("**/api/me", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 401,
            data: null,
            success: false,
            message: "Unauthorized",
            errors: [],
          }),
        }),
      );
      await page.goto("/e2e-fixtures/gate");
      await page.getByRole("button", { name: "Open gate" }).click();
      await expect(page.getByRole("heading", { name: "Sign up to start listening" })).toBeVisible();
      // Let the open animation settle so contrast is measured on final colours.
      await page.locator("[role=dialog][data-state=open]").waitFor({ state: "visible" });
      await page.evaluate(() =>
        Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
      );
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
