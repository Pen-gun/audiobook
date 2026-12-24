import { expect, test, type Page } from "@playwright/test";

const HYDRATION = /hydrat|didn't match|did not match/i;
const PAGES = ["/forgot-password", "/sign-in", "/"];
const THEMES = ["dark", "light", "system"] as const;

/** Collects React hydration errors, which surface as console errors or uncaught page errors. */
function watchHydration(page: Page) {
  const found: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && HYDRATION.test(m.text())) found.push(m.text());
  });
  page.on("pageerror", (e) => {
    if (HYDRATION.test(e.message)) found.push(e.message);
  });
  return found;
}

// Desktop only: the saved theme is read the same way on every device profile, so the mobile run adds nothing.
test.skip(({ isMobile }) => isMobile, "desktop only");

// A returning visitor has a saved theme before the first byte of the page loads.
for (const path of PAGES) {
  for (const theme of THEMES) {
    test(`${path} hydrates cleanly with a saved ${theme} theme`, async ({ page }) => {
      const found = watchHydration(page);
      await page.goto("/forgot-password");
      await page.evaluate((t) => localStorage.setItem("theme", t), theme);
      await page.goto(path);
      await page.reload({ waitUntil: "networkidle" });
      const expectDark = theme === "dark";
      if (theme !== "system") {
        await expect(page.locator("html")).toHaveClass(expectDark ? /dark/ : /^((?!dark).)*$/);
      }
      expect(found).toEqual([]);
    });
  }
}

test("a theme chosen through the menu survives a reload without a hydration error", async ({ page }) => {
  const found = watchHydration(page);
  await page.goto("/");
  // The toggle is a menu-less placeholder until hydrated; a click before that opens nothing.
  const toggle = page.getByRole("banner").getByRole("button", { name: "Theme" });
  await expect(toggle).toHaveAttribute("aria-haspopup", "menu");
  await toggle.click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(found).toEqual([]);
});
