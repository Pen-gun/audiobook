import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { authFile, EMPTY_STORAGE_STATE, signInAs } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { hydrated } from "./helpers/hydration";
import { E2E_USERS } from "./helpers/users";

// Radix modal menus mark the rest of the page aria-hidden while open (Tab is trapped inside the menu,
// so nothing behind it is reachable). axe still flags the hidden-but-tabbable page, the hidden <main> and
// <h1>, and the menu portal sitting outside any landmark. The phone Sheet passes the full rule set because
// axe's isModalOpen() recognises [role=dialog]/[aria-modal=true] and waives hidden-focusable content; it
// does not recognise role=menu. The menu itself is checked with every rule via include("[role=menu]").
const MODAL_MENU_RULES = ["aria-hidden-focus", "landmark-one-main", "page-has-heading-one", "region"];

/** Let open/close animations settle so axe measures final colours. */
async function settle(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
}

async function signedOut(page: Page) {
  await page.route("**/api/me", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ statusCode: 401, data: null, success: false, message: "Unauthorized", errors: [] }),
    }),
  );
}

async function expectNoOverlap(page: Page) {
  const header = page.locator("header").first();
  await expect(header.getByRole("button", { name: "Menu", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const wordmark = await header.getByRole("link", { name: "Earmark home" }).boundingBox();
  const actions = await header.locator("[data-slot=nav-actions]").boundingBox();
  expect(wordmark).not.toBeNull();
  expect(actions).not.toBeNull();
  const w = wordmark!;
  const a = actions!;
  const overlap = w.x < a.x + a.width && a.x < w.x + w.width && w.y < a.y + a.height && a.y < w.y + w.height;
  expect(overlap).toBe(false);
}

test("sign out from menu", async ({ browser, baseURL }) => {
  // A fresh session of its own: signing out revokes it, and must not touch the shared storageState.
  const context = await browser.newContext({ storageState: EMPTY_STORAGE_STATE, baseURL });
  try {
    const page = await context.newPage();
    await skipUnlessApi(page);
    await signInAs(page, E2E_USERS.listener, baseURL!);
    await page.goto("/library");
    await hydrated(page.getByRole("button", { name: "Account menu" }));
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  } finally {
    await context.close();
  }
});

test.describe("phone menu", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "phone only");
  });

  test("mobile menu opens with links and closes on Escape", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Menu", exact: true }));
    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Browse" })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Sign up free" })).toBeVisible();
    await expect(dialog.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("arrow keys move between the theme radios", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Menu", exact: true }));
    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    const group = page.getByRole("dialog").getByRole("radiogroup", { name: "Theme" });
    await expect(group).toBeVisible();
    const light = group.getByRole("radio", { name: "Light" });
    const dark = group.getByRole("radio", { name: "Dark" });
    await expect(light).toBeChecked();
    await light.focus();
    await page.keyboard.press("ArrowRight");
    await expect(dark).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(light).toBeFocused();
  });

  test("axe is clean with the phone menu open", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Menu", exact: true }));
    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await settle(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a menu link navigates and closes the sheet", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Menu", exact: true }));
    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    await page.getByRole("dialog").getByRole("link", { name: "Browse" }).tap();
    await expect(page).toHaveURL(/\/browse/);
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});

test.describe("desktop menus", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop only");
  });

  test("axe is clean with the theme menu open", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Theme" }));
    await page.getByRole("button", { name: "Theme" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await settle(page);
    const results = await new AxeBuilder({ page }).disableRules(MODAL_MENU_RULES).analyze();
    expect(results.violations).toEqual([]);
    const menuOnly = await new AxeBuilder({ page }).include("[role=menu]").analyze();
    expect(menuOnly.violations).toEqual([]);
  });

  test("theme menu opens with Enter and ArrowDown moves between items", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await hydrated(page.getByRole("button", { name: "Theme" }));
    await page.getByRole("button", { name: "Theme" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    const items = page.getByRole("menuitemradio");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(items.nth(2)).toBeFocused();
  });

  test.describe("signed in", () => {
    test.use({ storageState: authFile("listener") });

    test("axe is clean with the account menu open", async ({ page }) => {
      await skipUnlessApi(page);
      await page.goto("/");
      await hydrated(page.getByRole("button", { name: "Account menu" }));
      await page.getByRole("button", { name: "Account menu" }).click();
      await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
      await settle(page);
      const results = await new AxeBuilder({ page }).disableRules(MODAL_MENU_RULES).analyze();
      expect(results.violations).toEqual([]);
      const menuOnly = await new AxeBuilder({ page }).include("[role=menu]").analyze();
      expect(menuOnly.violations).toEqual([]);
    });

    test("account menu opens with Enter and ArrowDown moves between items", async ({ page }) => {
      await skipUnlessApi(page);
      await page.goto("/");
      await hydrated(page.getByRole("button", { name: "Account menu" }));
      await page.getByRole("button", { name: "Account menu" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("menu")).toBeVisible();
      const items = page.getByRole("menuitem");
      await expect(items.first()).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(items.nth(1)).toBeFocused();
    });
  });
});

test.describe("scroll rule", () => {
  test("the bottom rule appears only after scrolling past 8px", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    const header = page.locator("header[data-scrolled]");
    await expect(header).toHaveAttribute("data-scrolled", "false");
    await page.evaluate(() => {
      document.body.style.minHeight = "3000px";
      window.scrollTo(0, 400);
    });
    await expect(header).toHaveAttribute("data-scrolled", "true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(header).toHaveAttribute("data-scrolled", "false");
  });
});

test.describe("320px", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "viewport is set explicitly");
  });

  test("no horizontal scroll and no overlap, signed out", async ({ page }) => {
    await signedOut(page);
    await page.goto("/");
    await expectNoOverlap(page);
  });

  test.describe("signed in", () => {
    test.use({ storageState: authFile("listener") });

    test("no horizontal scroll and no overlap, signed in", async ({ page }) => {
      await skipUnlessApi(page);
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
      await expectNoOverlap(page);
    });
  });
});
