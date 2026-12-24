import { PERMISSION_DESCRIPTIONS, type PermissionKey } from "@audiobook/shared";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  adminApi,
  createRole,
  expectNoSidewaysScroll,
  listRoles,
  main,
  openAdmin,
  pageAs,
  removeRoles,
  resetThrowaway,
  setRoles,
  settled,
  throwawayUser,
  toast,
  type Throwaway,
} from "./helpers/admin";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const PREFIX = "e2e roles ";

const item = (page: Page, name: string) => main(page).locator("button[data-role-id]").filter({ hasText: name });
const editor = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const permission = (page: Page, key: PermissionKey) =>
  main(page).getByRole("checkbox", { name: PERMISSION_DESCRIPTIONS[key], exact: true });

async function openRoles(page: Page, query = "", theme?: "light" | "dark") {
  await openAdmin(page, `/admin/roles${query}`, "Roles", theme);
  await expect(item(page, "Listener").or(main(page).getByRole("button", { name: "Roles" })).first()).toBeVisible();
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the records are shared, tests set their own viewports");
  test.setTimeout(90_000); // signing the throwaway in may wait out the rate limit
  await skipUnlessApi(page);
});

let api: APIRequestContext;
let user: Throwaway;
test.beforeAll(async ({ playwright, baseURL }) => {
  test.setTimeout(90_000);
  api = await adminApi(playwright, baseURL!);
  if (!(await isApiReachable(api))) return;
  await removeRoles(api, PREFIX);
  user = await throwawayUser(playwright, api, baseURL!, "roles");
});
test.afterAll(async () => {
  if (await isApiReachable(api)) {
    if (user) await resetThrowaway(api, user);
    await removeRoles(api, PREFIX);
  }
  await api.dispose();
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("a new role gives its holder the Admin link, and deleting it takes it away", async ({ page, browser, baseURL }) => {
    const name = `${PREFIX}narrators`;
    await openRoles(page);
    await expect(main(page).getByText("Select a role to see what it can do.")).toBeVisible();
    await main(page).getByRole("button", { name: "New role" }).click();
    await expect(page).toHaveURL(/\?role=new$/);
    const create = main(page).getByRole("button", { name: "Create role" });
    await create.click();
    await expect(main(page).getByText("Enter a name.")).toBeVisible();
    await editor(page, "New role").getByRole("textbox", { name: "Name" }).fill(name);
    await permission(page, "book:update:any").click();
    await create.click();
    await expect(toast(page, "Role created.")).toBeVisible();
    await expect(item(page, name)).toHaveAttribute("aria-current", "true");
    await expect(item(page, name)).toContainText("1 permission · 0 people");
    const role = (await listRoles(api)).find((r) => r.name === name)!;
    expect(role.permissionKeys).toEqual(["book:update:any"]);
    await expect(page).toHaveURL(new RegExp(`\\?role=${role.id}$`));

    await setRoles(api, user, [role.id]);
    const theirs = await pageAs(browser, baseURL!, user.credentials);
    try {
      await theirs.goto("/");
      const menu = theirs.getByRole("button", { name: "Account menu" });
      await hydrated(menu);
      await menu.click();
      await expect(theirs.getByRole("menuitem", { name: "Admin" })).toBeVisible();
      await theirs.getByRole("menuitem", { name: "Admin" }).click();
      await expect(theirs).toHaveURL(/\/admin\/books$/);
      await expect(theirs.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveCount(1);

      await editor(page, name).getByRole("button", { name: "Delete role" }).click();
      const dialog = page.getByRole("dialog", { name: `Delete the ${name} role?` });
      await expect(dialog).toContainText("1 person will lose the permissions it gives.");
      await dialog.getByRole("button", { name: "Delete role" }).click();
      await expect(toast(page, "Role deleted.")).toBeVisible();
      await expect(item(page, name)).toHaveCount(0);
      await expect(page).toHaveURL(/\/admin\/roles$/);
      await expect(main(page).getByRole("heading", { level: 1 })).toBeFocused();

      const res = await theirs.reload();
      expect(res?.status()).toBe(404);
      await theirs.goto("/");
      await hydrated(menu);
      await menu.click();
      await expect(theirs.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
      await expect(theirs.getByRole("menuitem", { name: "Admin" })).toHaveCount(0);
    } finally {
      await theirs.context().close();
    }
  });

  test("a built-in role cannot be renamed or deleted; a taken name is refused", async ({ page }) => {
    await openRoles(page);
    await item(page, "Listener").click();
    const listener = editor(page, "Listener");
    await expect(listener.getByRole("textbox", { name: "Name" })).toBeDisabled();
    await expect(listener.getByText("Built-in roles can't be renamed.")).toBeVisible();
    await expect(listener.getByRole("button", { name: "Delete role" })).toHaveCount(0);
    await expect(listener.getByRole("button", { name: "Save changes" })).toBeDisabled();

    const taken = `${PREFIX}taken`;
    await createRole(api, taken, []);
    const before = await listRoles(api);
    await main(page).getByRole("button", { name: "New role" }).click();
    await editor(page, "New role").getByRole("textbox", { name: "Name" }).fill(taken);
    await main(page).getByRole("button", { name: "Create role" }).click();
    await expect(main(page).getByText("A role with this name already exists.")).toBeVisible();
    await expect(editor(page, "New role").getByRole("textbox", { name: "Name" })).toBeFocused();
    expect(await listRoles(api)).toHaveLength(before.length);
  });

  test("unsaved changes: another role and Back both ask first", async ({ page }) => {
    const [a, b] = [`${PREFIX}first`, `${PREFIX}second`];
    const { id } = await createRole(api, a, []);
    await createRole(api, b, []);
    await openRoles(page);
    await item(page, a).click();
    await permission(page, "genre:manage").click();
    const dialog = page.getByRole("dialog", { name: `Discard changes to ${a}?` });

    await page.goBack();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(permission(page, "genre:manage")).toBeChecked();
    await expect(page).toHaveURL(new RegExp(`\\?role=${id}$`));

    await item(page, b).click();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(dialog).toBeHidden();
    await expect(item(page, b)).toBeFocused();
    await expect(permission(page, "genre:manage")).toBeChecked();
    await expect(page).toHaveURL(new RegExp(`\\?role=${id}$`));

    await item(page, b).click();
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(editor(page, b)).toBeVisible();
    await page.goBack();
    await expect(editor(page, a)).toBeVisible();
    await page.goForward();
    await expect(editor(page, b)).toBeVisible();
    await expect(permission(page, "genre:manage")).not.toBeChecked();
    expect((await listRoles(api)).find((r) => r.id === id)!.permissionKeys).toEqual([]);

    // Saving works too, and the warning shows for the permission that opens everything.
    await editor(page, b).getByRole("textbox", { name: "Name" }).fill(`${b} renamed`);
    await permission(page, "role:manage").click();
    await expect(main(page).getByText("People with this permission can give others any permission they have themselves.")).toBeVisible();
    await permission(page, "role:manage").click();
    await permission(page, "genre:manage").click();
    await main(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Role saved.")).toBeVisible();
    await expect(item(page, `${b} renamed`)).toContainText("1 permission · 0 people");
  });

  test("phone: one pane at a time, and focus follows", async ({ page }) => {
    const name = `${PREFIX}phone`;
    await createRole(api, name, []);
    await page.setViewportSize({ width: 390, height: 844 });
    await openRoles(page);
    await item(page, name).click();
    await expect(editor(page, name).getByRole("heading", { name })).toBeFocused();
    await expect(item(page, name)).toBeHidden();

    const back = main(page).getByRole("button", { name: "Roles", exact: true });
    await back.click();
    await expect(item(page, name)).toBeFocused();
    await expect(editor(page, name)).toHaveCount(0);

    await item(page, name).click();
    await permission(page, "genre:manage").click();
    await back.click();
    const dialog = page.getByRole("dialog", { name: `Discard changes to ${name}?` });
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(back).toBeFocused();
    await back.click();
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(item(page, name)).toBeFocused();

    await item(page, name).click();
    await editor(page, name).getByRole("button", { name: "Delete role" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete role" }).click();
    await expect(toast(page, "Role deleted.")).toBeVisible();
    await expect(main(page).getByRole("heading", { level: 1 })).toBeFocused();
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: list, editor, dialog; no sideways scroll`, async ({ page }) => {
      const name = `${PREFIX}${theme} ${"longwordwithoutspaces".repeat(2)}`.slice(0, 50);
      const { id } = await createRole(api, name, ["role:manage"]);
      await openRoles(page, "", theme);
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 768, 390, 320]);
      await page.setViewportSize({ width: 1280, height: 800 });
      await openRoles(page, `?role=${id}`);
      await expect(permission(page, "role:manage")).toBeChecked();
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 1024, 768, 700, 390, 320]);
      expect(await axeViolations(page)).toEqual([]);
      await editor(page, name).getByRole("button", { name: "Delete role" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
