import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { adminApi, expectNoSidewaysScroll, listGenres, main, openAdmin, removeGenres, settled, toast } from "./helpers/admin";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";

const PREFIX = "e2e genre";

const field = (page: Page) => main(page).getByRole("textbox", { name: "New genre name" });
const row = (page: Page, name: string) =>
  main(page)
    .getByRole("table", { name: "Genres" })
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: `Options for ${name}`, exact: true }) });

async function openGenres(page: Page, theme?: "light" | "dark") {
  await openAdmin(page, "/admin/genres", "Genres", theme);
  await expect(row(page, "Mystery")).toBeVisible();
}
async function add(page: Page, name: string) {
  await field(page).fill(name);
  await field(page).press("Enter");
}
async function choose(page: Page, genre: string, item: string) {
  await row(page, genre).getByRole("button", { name: /^Options for / }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the records are shared, tests set their own viewports");
  await skipUnlessApi(page);
});

let api: APIRequestContext;
test.beforeAll(async ({ playwright, baseURL }) => {
  api = await adminApi(playwright, baseURL!);
  if (await isApiReachable(api)) await removeGenres(api, PREFIX);
});
test.afterAll(async () => {
  if (await isApiReachable(api)) await removeGenres(api, PREFIX);
  await api.dispose();
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });
  test("gets a 404", async ({ page }) => {
    const res = await page.goto("/admin/genres");
    expect(res?.status()).toBe(404);
  });
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("add, rename, delete", async ({ page }) => {
    const [one, two] = [`${PREFIX} one`, `${PREFIX} two`];
    await openGenres(page);
    await add(page, one);
    await expect(toast(page, "Genre added.")).toBeVisible();
    await expect(row(page, one)).toBeVisible();
    await expect(row(page, one).getByRole("link")).toHaveAttribute("href", "/browse?genre=e2e-genre-one");
    await expect(field(page)).toHaveValue("");
    // In name order: after a name before it, whatever the owner's own genres are.
    const names = await main(page).getByRole("button", { name: /^Options for / }).evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")!));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    await choose(page, one, "Rename");
    const input = main(page).getByRole("textbox", { name: "Genre name", exact: true });
    await expect(input).toBeFocused();
    // No published book uses it, so there is no warning about old links.
    await expect(main(page).getByText(/Old links to this genre/)).toHaveCount(0);
    await input.press("Escape");
    await expect(row(page, one).getByRole("button", { name: /^Options for / })).toBeFocused();
    await choose(page, one, "Rename");
    await input.fill(two);
    await input.press("Enter");
    await expect(toast(page, "Genre renamed.")).toBeVisible();
    await expect(row(page, two).getByRole("button", { name: /^Options for / })).toBeFocused();
    await expect(row(page, one)).toHaveCount(0);

    await choose(page, two, "Delete genre");
    const dialog = page.getByRole("dialog", { name: `Delete ${two}?` });
    await expect(dialog.getByText("No published books use it.")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(row(page, two).getByRole("button", { name: /^Options for / })).toBeFocused();
    await choose(page, two, "Delete genre");
    await dialog.getByRole("button", { name: "Delete genre" }).click();
    await expect(toast(page, "Genre deleted.")).toBeVisible();
    await expect(row(page, two)).toHaveCount(0);
    await expect(main(page).getByRole("heading", { level: 1 })).toBeFocused();
    expect((await listGenres(api)).filter((g) => g.name.startsWith(PREFIX))).toEqual([]);
  });

  test("an existing name, an empty one and one without letters are refused", async ({ page }) => {
    // Its own genre, added twice: an existing name typed wrong would create a genre no clean-up knows.
    const twice = `${PREFIX} twice`;
    await openGenres(page);
    await add(page, twice);
    await expect(row(page, twice)).toBeVisible();
    const before = await listGenres(api);
    await add(page, twice.toUpperCase());
    await expect(main(page).getByText("A genre with this name already exists.")).toBeVisible();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveAttribute("aria-invalid", "true");
    await add(page, " ");
    await expect(main(page).getByText("Enter a name.")).toBeVisible();
    await add(page, "!!!");
    await expect(main(page).getByText("Use at least one letter or number.")).toBeVisible();
    expect((await listGenres(api)).map((g) => g.id)).toEqual(before.map((g) => g.id));
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: list, field error, rename, dialog; no sideways scroll`, async ({ page }) => {
      const name = `${PREFIX} ${theme} ${"longwordwithoutspaces".repeat(2)}`.slice(0, 60);
      await openGenres(page, theme);
      expect(await axeViolations(page)).toEqual([]);
      await add(page, name);
      await expect(row(page, name)).toBeVisible();
      await add(page, name);
      await expect(main(page).getByText("A genre with this name already exists.")).toBeVisible();
      await choose(page, name, "Rename");
      await expect(main(page).getByRole("textbox", { name: "Genre name", exact: true })).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 768, 700, 390, 320]);
      await main(page).getByRole("button", { name: "Cancel" }).click();
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [390, 320]);
      await choose(page, name, "Delete genre");
      await expect(page.getByRole("dialog")).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
