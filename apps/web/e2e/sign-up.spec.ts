import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { EMPTY_STORAGE_STATE, isApiReachable, waitOutRateLimit } from "./helpers/auth";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;
const PASSWORD = "signup-e2e-123";

/** A reserved, undeliverable address, unique per project, run and retry. */
const uniqueEmail = (project: string) => `e2e+${project}-${Date.now()}-${randomUUID().slice(0, 8)}@e2e.test`;

/** Fills the real form and submits. A 429 is waited out and the form is resubmitted. */
async function submitSignUp(page: Page, user: { name: string; email: string; password: string }) {
  for (let attempt = 0; ; attempt++) {
    await page.getByLabel("Name").fill(user.name);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-up/email") && r.request().method() === "POST"),
      page.getByRole("button", { name: "Create account" }).click(),
    ]);
    if (attempt >= 4 || !(await waitOutRateLimit(res))) return res;
  }
}

/** The dev-only Next overlay is not part of the product (see layout.spec.ts). */
async function axeViolations(page: Page) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  return (await new AxeBuilder({ page }).analyze()).violations;
}

test.describe("page (no API needed)", () => {
  test("shows the heading, the title and a column no wider than 400px", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page).toHaveTitle("Sign up · Earmark");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();
    await expect(main.getByText("Free to stream. No card needed.")).toBeVisible();
    await expect(main.getByLabel("Name")).toBeVisible();
    await expect(main.getByLabel("Email")).toBeVisible();
    await expect(main.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(main.getByText("At least 8 characters.")).toBeVisible();
    const box = await main.getByRole("button", { name: "Create account" }).boundingBox();
    expect(box!.width).toBeLessThanOrEqual(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("an empty submit shows three errors and focuses Name", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByRole("button", { name: "Create account" }).click();
    const main = page.getByRole("main");
    await expect(main.locator("#name-error")).toBeVisible();
    await expect(main.locator("#email-error")).toBeVisible();
    await expect(main.locator("#password-error")).toBeVisible();
    await expect(main.getByLabel("Name")).toBeFocused();
    await expect(main.getByLabel("Name")).toHaveAttribute("aria-invalid", "true");
  });

  test("a 7-character password shows the length error", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByLabel("Name").fill("Short Pass");
    await page.getByLabel("Email").fill("short@e2e.test");
    await page.getByLabel("Password", { exact: true }).fill("1234567");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("main").getByText("Use at least 8 characters.")).toBeVisible();
  });

  test("the sign-in link carries a safe returnTo, and drops an unsafe one", async ({ page }) => {
    await page.goto("/sign-up?returnTo=%2Flibrary");
    const link = page.getByRole("main").getByRole("link", { name: "Sign in", exact: true });
    await expect(link).toHaveAttribute("href", "/sign-in?returnTo=%2Flibrary");
    await page.goto("/sign-up?returnTo=https%3A%2F%2Fevil.com");
    await expect(link).toHaveAttribute("href", "/sign-in");
  });

  test("axe is clean on the empty form", async ({ page }) => {
    await page.goto("/sign-up");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean while the form shows field errors", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("#name-error")).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
});

// One real account is created, once, in chromium only: sign-up is rate-limited like sign-in, and each run
// leaves a user behind. The address is undeliverable, and without RESEND_API_KEY the API only logs the mail.
test.describe("with the API", () => {
  test("signs up, lands signed in, and a second sign-up with the same email is refused", async ({
    browser,
    baseURL,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "creates a real account: desktop only");
    const email = uniqueEmail(testInfo.project.name);
    const ctx = await browser.newContext({ baseURL, storageState: EMPTY_STORAGE_STATE });
    const page = await ctx.newPage();
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);

    try {
      await page.goto("/sign-up");
      const res = await submitSignUp(page, { name: "Sign Up E2E", email, password: PASSWORD });
      expect(res.status()).toBe(200);

      const main = page.getByRole("main");
      const heading = main.getByRole("heading", { level: 1, name: "Check your email" });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(main.getByText(`We sent a link to ${email}.`)).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await main.getByRole("button", { name: "Continue" }).click();
      await expect(page).toHaveURL(/^[^?#]*\/$/);
      await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Email verification" }).getByText("Verify your email to start listening."),
      ).toBeVisible();

      // A signed-in visitor is sent away from the form.
      await page.goto("/sign-up");
      await expect(page).toHaveURL(/^[^?#]*\/$/);
    } finally {
      await ctx.close();
    }

    // From a fresh signed-out context, the same email is refused with a way to sign in.
    const again = await browser.newContext({ baseURL, storageState: EMPTY_STORAGE_STATE });
    try {
      const dup = await again.newPage();
      await dup.goto("/sign-up");
      const res = await submitSignUp(dup, { name: "Sign Up E2E", email, password: PASSWORD });
      expect(res.status()).toBeGreaterThanOrEqual(400);
      const error = dup.getByRole("main").locator("#email-error");
      await expect(error).toContainText("An account with this email already exists.");
      await expect(dup.getByLabel("Email")).toBeFocused();
      await expect(error.getByRole("link", { name: "Sign in instead" })).toHaveAttribute("href", "/sign-in");
      expect(await axeViolations(dup)).toEqual([]);
    } finally {
      await again.close();
    }
  });
});
