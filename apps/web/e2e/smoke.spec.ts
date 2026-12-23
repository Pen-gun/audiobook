import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function chooseTheme(page: Page, name: "Light" | "Dark" | "System") {
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("menuitem", { name }).click();
}

test("dark persists across reload without flash", async ({ page }) => {
  await page.goto("/dev/design");
  await chooseTheme(page, "Dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("system follows OS", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/design");
  await chooseTheme(page, "System");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

for (const theme of ["Light", "Dark"] as const) {
  test(`no axe violations (${theme})`, async ({ page }) => {
    await page.goto("/dev/design");
    await chooseTheme(page, theme);
    if (theme === "Dark") {
      await expect(page.locator("html")).toHaveClass(/dark/);
    } else {
      await expect(page.locator("html")).not.toHaveClass(/dark/);
    }
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}
