import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  adminApi,
  createBook,
  createRole,
  expectNoSidewaysScroll,
  main,
  openAdmin,
  pageAs,
  removeBooks,
  removeRoles,
  setRoles,
  settled,
  throwawayUser,
  resetThrowaway,
  type Throwaway,
} from "./helpers/admin";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const PREFIX = "e2e list ";
const LONG = `${PREFIX}book with a title so long that it has to be cut short before it can push the table wide`;
const SEEDED = ["The Silent Signal", "Harbor Lights", "Roots & Circuits"];

const table = (page: Page) => main(page).getByRole("table", { name: "Books" });
const search = (page: Page) => main(page).getByRole("searchbox");
const link = (page: Page, title: string) => main(page).getByRole("link", { name: title });

const openList = async (page: Page, query = "", theme?: "light" | "dark") => {
  await openAdmin(page, `/admin/books${query}`, "Books", theme);
  await expect(main(page).getByRole("link", { name: /./ }).first()).toBeVisible();
};

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the records are shared, tests set their own viewports");
  await skipUnlessApi(page);
});

let api: APIRequestContext;
let draftId = "";
test.beforeAll(async ({ playwright, baseURL }) => {
  api = await adminApi(playwright, baseURL!);
  if (!(await isApiReachable(api))) return;
  await removeBooks(api, PREFIX);
  await removeRoles(api, PREFIX);
  draftId = (await createBook(api, LONG, { chapters: ["One", "Two"] })).id;
});
test.afterAll(async () => {
  if (await isApiReachable(api)) {
    await removeBooks(api, PREFIX);
    await removeRoles(api, PREFIX);
  }
  await api.dispose();
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("sees the seeded books and filters by status", async ({ page }) => {
    await openList(page);
    await expect(table(page).locator("caption")).toHaveText("Books");
    for (const title of SEEDED) await expect(link(page, title)).toBeVisible();
    await expect(link(page, LONG)).toBeVisible();
    await expect(table(page).getByRole("row", { name: new RegExp(PREFIX) })).toContainText("2 min");

    await main(page).getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Published" }).click();
    await expect(page).toHaveURL(/\/admin\/books\?status=PUBLISHED$/);
    for (const title of SEEDED) await expect(link(page, title)).toBeVisible();
    await expect(link(page, LONG)).toHaveCount(0);
  });

  test("search narrows the list, and clearing the filters brings it back", async ({ page }) => {
    await openList(page);
    await search(page).fill("harbor");
    await expect(page).toHaveURL(/\?q=harbor$/);
    await expect(link(page, "The Silent Signal")).toHaveCount(0);
    await expect(link(page, "Harbor Lights")).toBeVisible();

    await search(page).fill("e2e nothing is called this");
    await expect(main(page).getByText("No books match")).toBeVisible();
    await main(page).getByRole("button", { name: "Clear filters" }).click();
    await expect(link(page, "The Silent Signal")).toBeVisible();
    await expect(search(page)).toHaveValue("");
  });

  test("a click anywhere on a row opens its editor, but not one on the menu", async ({ page }) => {
    await openList(page);
    const row = table(page).getByRole("row", { name: new RegExp(PREFIX) });
    await row.getByRole("button", { name: /^Actions for / }).click();
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeVisible();
    // Only a published book has a page on the site.
    await expect(page.getByRole("menuitem", { name: "View on site" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/admin/books");

    await row.getByRole("cell").nth(4).click();
    await expect(page).toHaveURL(new RegExp(`/admin/books/${draftId}$`));
    await expect(main(page).getByRole("heading", { level: 1, name: LONG })).toBeVisible();
  });

  test("phone: the list form, and no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openList(page);
    await expect(main(page).getByRole("list", { name: "Books" })).toBeVisible();
    await expect(table(page)).toHaveCount(0);
    await expect(link(page, PREFIX)).toBeVisible();
    await expectNoSidewaysScroll(page, [1280, 1024, 768, 700, 390, 320]);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: table, open menu, phone list`, async ({ page }) => {
      await openList(page, "", theme);
      expect(await axeViolations(page)).toEqual([]);
      await main(page).getByRole("button", { name: "Actions for Harbor Lights" }).click();
      await expect(page.getByRole("menuitem", { name: "View on site" })).toBeVisible();
      await settled(page);
      expect(await axeViolations(page, "[role=menu]")).toEqual([]);
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(main(page).getByRole("list", { name: "Books" })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });

  test("sees the list but cannot create or import", async ({ page }) => {
    await openList(page);
    await expect(link(page, "Harbor Lights")).toBeVisible();
    await hydrated(search(page));
    await page.waitForLoadState("networkidle"); // the live permissions have answered
    await expect(main(page).getByRole("link", { name: "New book" })).toHaveCount(0);
    await expect(main(page).getByRole("link", { name: "Import from LibriVox" })).toHaveCount(0);
  });
});

test("a role with only book:create sees its own books and can work on its draft", async ({ playwright, browser, baseURL }) => {
  test.setTimeout(90_000);
  let user: Throwaway | undefined;
  const title = `${PREFIX}made by a creator`;
  try {
    user = await throwawayUser(playwright, api, baseURL!, "books-list");
    const role = await createRole(api, `${PREFIX}creators`, ["book:create"]);
    await setRoles(api, user, [role.id]);
    const page = await pageAs(browser, baseURL!, user.credentials);
    try {
      await openAdmin(page, "/admin/books", "Books");
      await expect(main(page).getByText("No books yet")).toBeVisible();
      await expect(main(page).getByRole("alert")).toHaveCount(0);
      expect(await axeViolations(page)).toEqual([]);

      await main(page).getByRole("link", { name: "New book" }).first().click(); // the empty list has one too
      await expect(main(page).getByRole("heading", { level: 1, name: "New book" })).toBeVisible();
      await main(page).getByLabel("Title").fill(title);
      await main(page).getByLabel("Author").fill("E2E Author");
      await main(page).getByRole("button", { name: "Create book" }).click();
      await expect(page).toHaveURL(/\/admin\/books\/(?!new$)[^/]+$/);
      await main(page).getByLabel("Author").fill("Edited Author");
      await main(page).getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Changes saved.")).toBeVisible();
      await main(page).getByRole("button", { name: "Submit for review" }).click();
      await expect(main(page).getByText("You can see this book, but not edit it.")).toBeVisible();
      await expect(main(page).getByLabel("Author")).toBeDisabled();
    } finally {
      await page.context().close();
    }
  } finally {
    if (user) await resetThrowaway(api, user);
  }
});
