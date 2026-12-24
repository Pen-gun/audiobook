import { expect, test, type Browser, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockChapterAudio } from "./helpers/audio";
import { EMPTY_STORAGE_STATE, isApiReachable, signInAs, type Credentials } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

/** A fresh session of its own: signing out revokes it, and must not touch the shared storage states. */
async function withFreshSession(
  browser: Browser,
  baseURL: string,
  user: () => Credentials,
  run: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({ storageState: EMPTY_STORAGE_STATE, baseURL });
  try {
    const page = await context.newPage();
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    await signInAs(page, user(), baseURL);
    await run(page);
  } finally {
    await context.close();
  }
}

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "desktop flows run in the chromium project");
  test.setTimeout(90_000); // signInAs may wait out the sign-in rate limit
});

test("signing out while playing saves first, then stops the player", async ({ browser, baseURL }) => {
  // The moderator, not the listener: player.spec.ts asserts on the listener's saved progress in parallel.
  await withFreshSession(browser, baseURL!, () => E2E_USERS.moderator, async (page) => {
    const calls: string[] = [];
    page.on("response", (res) => {
      const method = res.request().method();
      if (method === "PUT" && res.url().includes("/api/progress/")) calls.push(`progress ${res.status()}`);
      if (method === "POST" && res.url().includes("/api/auth/sign-out")) calls.push(`sign-out ${res.status()}`);
    });
    await mockChapterAudio(page);
    await page.goto("/e2e-fixtures/player");
    await page.getByRole("button", { name: "Play book" }).click();
    await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime))
      .toBeGreaterThan(0);

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();

    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("region", { name: "Audio player" })).toHaveCount(0);
    expect(await page.evaluate(() => [...document.querySelectorAll("audio")].every((a) => a.paused))).toBe(true);
    expect(calls).toContain("sign-out 200");
    expect(calls.slice(0, calls.indexOf("sign-out 200"))).toContain("progress 200");
    expect(calls.slice(calls.indexOf("sign-out 200") + 1)).toEqual([]);
    expect(calls).not.toContain("progress 401");
  });
});

test("Back after signing out of /admin does not show the admin shell", async ({ browser, baseURL }) => {
  await withFreshSession(browser, baseURL!, () => E2E_USERS.moderator, async (page) => {
    await page.goto("/nope");
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    await page.goto("/admin/books");
    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Users" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fadmin%2Fusers$/);
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
    await expect(page.getByText(E2E_USERS.moderator.name)).toHaveCount(0);

    // Further back, to a listener page: neither its rendered state nor a cached /api/me may bring the user back.
    await page.goBack();
    await expect(page).toHaveURL(/returnTo=%2Fadmin%2Fbooks$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/nope$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
  });
});
