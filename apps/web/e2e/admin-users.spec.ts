import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  adminApi,
  ban,
  createRole,
  expectNoSidewaysScroll,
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
import { authFile, isApiReachable, submitSignIn } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { E2E_USERS } from "./helpers/users";

const PREFIX = "e2e users ";
const ROLE = `${PREFIX}helpers`;

const table = (page: Page) => main(page).getByRole("table", { name: "Users" });
const row = (page: Page, email: string) => table(page).getByRole("row").filter({ hasText: email });
const card = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });

/** Searches, and waits for the one person it finds: until then the rows still move under the pointer. */
async function find(page: Page, q: string, theme?: "light" | "dark") {
  await openAdmin(page, "/admin/users", "Users", theme);
  await expect(table(page).getByRole("link").first()).toBeVisible();
  await main(page).getByRole("searchbox", { name: "Search users" }).fill(q);
  await expect(page).toHaveURL(/\?q=/);
  await expect(table(page).getByRole("link")).toHaveCount(1);
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the records are shared, tests set their own viewports");
  test.setTimeout(90_000); // signing the throwaway in may wait out the rate limit
  await skipUnlessApi(page);
});

let api: APIRequestContext;
let user: Throwaway;
let roleId = "";
test.beforeAll(async ({ playwright, baseURL }) => {
  test.setTimeout(90_000);
  api = await adminApi(playwright, baseURL!);
  if (!(await isApiReachable(api))) return;
  await removeRoles(api, PREFIX);
  roleId = (await createRole(api, ROLE, ["user:read", "user:ban"])).id;
  user = await throwawayUser(playwright, api, baseURL!, "users");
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

  test("finds Ada; an unknown name says so and Clear search brings everyone back", async ({ page }) => {
    await find(page, "ada list");
    await expect(row(page, E2E_USERS.listener.email)).toContainText("Listener");
    await expect(row(page, E2E_USERS.listener.email)).toContainText("Active");
    await main(page).getByRole("searchbox").fill("nobody-has-this-name");
    await expect(main(page).getByText('No users match "nobody-has-this-name".').last()).toBeVisible();
    await main(page).getByRole("button", { name: "Clear search" }).click();
    await expect(main(page).getByRole("searchbox")).toHaveValue("");
    await main(page).getByRole("searchbox").fill("banned@e2e.test");
    await expect(row(page, "banned@e2e.test")).toContainText("Banned");
  });

  test("gives a role, the list shows it, and takes it away again", async ({ page }) => {
    await find(page, user.email);
    // The name's link lies over the whole row, so the cell itself never takes the click.
    await row(page, user.email).getByRole("cell").nth(3).click({ force: true });
    await expect(main(page).getByRole("heading", { level: 1, name: user.name })).toBeVisible();
    const roles = card(page, "Roles");
    const save = roles.getByRole("button", { name: "Save roles" });
    await expect(roles.getByRole("checkbox", { name: "Listener" })).toBeChecked();
    await expect(save).toBeDisabled();
    await roles.getByRole("checkbox", { name: ROLE }).click();
    await save.click();
    await expect(toast(page, "Roles updated.")).toBeVisible();
    await expect(save).toBeDisabled();

    await main(page).getByRole("link", { name: "Users" }).click();
    await main(page).getByRole("searchbox").fill(user.email);
    await expect(page).toHaveURL(/\?q=/);
    await expect(table(page).getByRole("link")).toHaveCount(1);
    await expect(row(page, user.email)).toContainText(ROLE);
    await expect(row(page, user.email)).toContainText("Listener");
    // A link pressed right after typing still opens: the search must not write its URL over the navigation.
    await main(page).getByRole("searchbox").fill("e2e+throwaway-users");
    await row(page, user.email).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/admin/users/${user.id}$`));
    await roles.getByRole("checkbox", { name: ROLE }).click();
    await save.click();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(roles.getByRole("checkbox", { name: "Listener" })).toBeChecked();
    await expect(roles.getByRole("checkbox", { name: ROLE })).not.toBeChecked();
  });

  test("bans and unbans", async ({ page }) => {
    await openAdmin(page, `/admin/users/${user.id}`, user.name);
    const access = card(page, "Access");
    await access.getByRole("button", { name: "Ban user" }).click();
    const dialog = page.getByRole("dialog", { name: `Ban ${user.name}?` });
    await dialog.getByRole("button", { name: "Ban user" }).click();
    await expect(toast(page, `${user.name} is banned.`)).toBeVisible();
    await expect(dialog).toBeHidden();
    const unban = access.getByRole("button", { name: "Unban user" });
    await expect(unban).toBeFocused();
    await expect(access).toContainText(`${user.name} can't sign in.`);
    await unban.click();
    await expect(toast(page, `${user.name} can sign in again.`)).toBeVisible();
    await expect(access.getByRole("button", { name: "Ban user" })).toBeVisible();
  });

  test("cannot ban themselves; an unknown user is not found", async ({ page }) => {
    await find(page, E2E_USERS.admin.email);
    await row(page, E2E_USERS.admin.email).getByRole("link").click();
    await expect(card(page, "Access").getByText("You can't ban yourself.")).toBeVisible();
    await expect(card(page, "Access").getByRole("button")).toHaveCount(0);
    await page.goto("/admin/users/nope");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: list, detail, ban dialog; no sideways scroll`, async ({ page }) => {
      await openAdmin(page, "/admin/users", "Users", theme);
      await expect(table(page).getByText("Unverified").first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await find(page, "banned@e2e.test");
      await expect(row(page, "banned@e2e.test")).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 1024, 768, 700, 390, 320]);
      expect(await axeViolations(page)).toEqual([]);

      await openAdmin(page, `/admin/users/${user.id}`, user.name);
      await expect(card(page, "Roles").getByRole("checkbox").first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 768, 390, 320]);
      await card(page, "Access").getByRole("button", { name: "Ban user" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });

  test("sees the people, but no role checkboxes and no Ban", async ({ page }) => {
    await find(page, "ada list");
    await row(page, E2E_USERS.listener.email).getByRole("link").click();
    await expect(main(page).getByRole("heading", { level: 1, name: E2E_USERS.listener.name })).toBeVisible();
    await expect(card(page, "Roles").getByRole("listitem").filter({ hasText: "Listener" })).toBeVisible();
    await expect(main(page).getByRole("checkbox")).toHaveCount(0);
    await expect(main(page).getByRole("button", { name: "Ban user" })).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
  });
});

test("an admin who loses the role while on the page leaves it", async ({ browser, baseURL }) => {
  await setRoles(api, user, [roleId]);
  const page = await pageAs(browser, baseURL!, user.credentials);
  try {
    await openAdmin(page, "/admin/users", "Users");
    await expect(table(page).getByRole("link").first()).toBeVisible();
    await setRoles(api, user);
    await main(page).getByRole("searchbox").fill("ada");
    await expect(page).toHaveURL(/^[^?#]*\/$/);
    await expect(table(page)).toHaveCount(0);
    await expect(page.getByText(E2E_USERS.listener.email)).toHaveCount(0);
  } finally {
    await page.context().close();
  }
});

test("an admin banned while on the page is sent to sign-in and sees no data", async ({ browser, baseURL }) => {
  await setRoles(api, user, [roleId]);
  const page = await pageAs(browser, baseURL!, user.credentials);
  try {
    await openAdmin(page, "/admin/users", "Users");
    await expect(table(page).getByRole("link").first()).toBeVisible();
    await ban(api, user);
    await main(page).getByRole("searchbox").fill("ada");
    await expect(page).toHaveURL(/\/sign-in(\?|$)/);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(table(page)).toHaveCount(0);
    await expect(page.getByText(E2E_USERS.listener.email)).toHaveCount(0);

    // Signing in again says why it does not work, and Back shows no admin page.
    await submitSignIn(page, user.credentials);
    await expect(main(page).getByRole("alert")).toHaveText("This account has been suspended.");
    await page.goBack();
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
    await expect(page.getByText(E2E_USERS.listener.email)).toHaveCount(0);
  } finally {
    await page.context().close();
    await resetThrowaway(api, user);
  }
});

test("signing out of an admin page ends on the home page", async ({ browser, baseURL }) => {
  await setRoles(api, user, [roleId]);
  const page = await pageAs(browser, baseURL!, user.credentials);
  const visited: string[] = [];
  page.on("framenavigated", (frame) => visited.push(frame.url()));
  try {
    await openAdmin(page, "/admin/users", "Users");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page).toHaveURL(/^[^?#]*\/$/);
    expect(visited.filter((url) => url.includes("/sign-in"))).toEqual([]);
  } finally {
    await page.context().close();
  }
});
