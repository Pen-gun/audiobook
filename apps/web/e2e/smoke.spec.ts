import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hydrated } from "./helpers/hydration";

async function chooseTheme(page: Page, name: "Light" | "Dark" | "System") {
  const trigger = page.getByRole("button", { name: "Theme" });
  await hydrated(trigger);
  await trigger.click();
  const item = page.getByRole("menuitemradio", { name });
  await item.click();
  await expect(page.getByRole("menu")).toBeHidden();
  await trigger.click();
  await expect(page.getByRole("menuitemradio", { name })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
}

test("dark persists across reload without flash", async ({ page }) => {
  await page.goto("/dev/design");
  await chooseTheme(page, "Dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "domcontentloaded" });
  const className = await page.evaluate(() => document.documentElement.className);
  expect(className).toContain("dark");
});

test("system follows OS", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/design");
  await chooseTheme(page, "System");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("tokens resolve (radius, shadow, fonts)", async ({ page }) => {
  await page.goto("/dev/design");
  const style = (testid: string, prop: string) =>
    page.getByTestId(testid).evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
  expect(await style("radius-sm", "border-top-left-radius")).toBe("6px");
  expect(await style("radius-md", "border-top-left-radius")).toBe("10px");
  expect(await style("radius-lg", "border-top-left-radius")).toBe("14px");
  expect(await style("shadow-popover", "box-shadow")).toContain("24px -8px");
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(bodyFont).toContain("Geist");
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
