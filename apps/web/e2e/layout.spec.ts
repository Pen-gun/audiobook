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
