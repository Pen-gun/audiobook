import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { authFile, EMPTY_STORAGE_STATE, isApiReachable } from "./helpers/auth";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

async function skipUnlessApi(page: Page) {
  test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
}

/** The admin nav landmark. The site header and footer are not rendered here, but scoping keeps it explicit. */
const adminNav = (page: Page) => page.getByRole("navigation", { name: "Admin" });

test.describe("listener", () => {
  test.use({ storageState: authFile("listener") });

  test("gets 404 at /admin", async ({ page }) => {
    await skipUnlessApi(page);
    const res = await page.goto("/admin");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});

test.describe("signed out", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });

  test("is redirected to sign-in with returnTo", async ({ page }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fadmin%2Fusers$/);
  });

  test("keeps the query string in returnTo", async ({ page }) => {
    await page.goto("/admin/books?status=DRAFT");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fadmin%2Fbooks%3Fstatus%3DDRAFT$/);
  });
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });

  test("lands on books and cannot open roles", async ({ page }, testInfo) => {
    await skipUnlessApi(page);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/books$/);
    await expect(page.getByRole("heading", { level: 1, name: "Books" })).toBeVisible();
    await expect(page).toHaveTitle("Books · Admin · Earmark");
    if (testInfo.project.name !== "mobile") {
      const nav = adminNav(page);
      await expect(nav.getByRole("link", { name: "Books" })).toHaveAttribute("aria-current", "page");
      await expect(nav.getByRole("link", { name: "Users" })).toBeVisible();
      await expect(nav.getByRole("link", { name: "Roles" })).toHaveCount(0);
    }
    const res = await page.goto("/admin/roles");
    expect(res?.status()).toBe(404);
  });
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("sees five sidebar items", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "sidebar is desktop only");
    await skipUnlessApi(page);
    await page.goto("/admin/books");
    const nav = adminNav(page);
    for (const name of ["Books", "Imports", "Genres", "Users", "Roles"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(nav.getByRole("link")).toHaveCount(5);
    await expect(page.getByRole("link", { name: "Back to Earmark" })).toHaveAttribute("href", "/");
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("phone admin menu opens, navigates and is axe clean", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "phone only");
    await skipUnlessApi(page);
    await page.goto("/admin/books");
    await expect(page.getByText("Earmark Admin · Books")).toBeVisible();
    await page.getByRole("button", { name: "Admin menu" }).tap();
    const dialog = page.getByRole("dialog", { name: "Admin menu" });
    await expect(dialog).toBeVisible();
    for (const name of ["Books", "Imports", "Genres", "Users", "Roles"]) {
      await expect(dialog.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true })).toBeVisible();
    }
    // Let the slide-in settle so axe measures final colours.
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await dialog.getByRole("link", { name: "Users", exact: true }).tap();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();
  });

  test("page is axe clean", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "phone covered by the menu test");
    await skipUnlessApi(page);
    await page.goto("/admin/books");
    await expect(page.getByRole("heading", { level: 1, name: "Books" })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
