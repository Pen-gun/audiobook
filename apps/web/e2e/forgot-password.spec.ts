import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { axeViolations } from "./helpers/axe";
import { EMPTY_STORAGE_STATE, isApiReachable, waitOutRateLimit } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;
const RESET_ENDPOINT = /\/api\/auth\/request-password-reset/;
const SEND = "Send reset link";

// The browser calls the API cross-origin, so a fulfilled response needs the CORS headers (and the preflight an answer).
const corsHeaders = (baseURL: string) => ({
  "access-control-allow-origin": new URL(baseURL).origin,
  "access-control-allow-credentials": "true",
  "access-control-allow-headers": "content-type",
  "access-control-allow-methods": "POST, OPTIONS",
});

/** Answers the reset request with a fixed status; the preflight is answered too. */
async function mockReset(page: Page, baseURL: string, status: number, body: object = { status: true }) {
  const CORS = corsHeaders(baseURL);
  await page.route(RESET_ENDPOINT, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) }),
  );
}

/** Submits the form. A 429 from the real API is waited out and the form resubmitted. */
async function submitReal(page: Page, email: string) {
  const main = page.getByRole("main");
  for (let attempt = 0; ; attempt++) {
    await main.getByLabel("Email").fill(email);
    const [res] = await Promise.all([
      page.waitForResponse((r) => RESET_ENDPOINT.test(r.url()) && r.request().method() === "POST"),
      main.getByRole("button", { name: SEND }).click(),
    ]);
    if (attempt >= 4 || !(await waitOutRateLimit(res))) return res;
  }
}

test.describe("page (no API needed)", () => {
  test("shows the heading, the title and the form", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page).toHaveTitle("Reset password · Earmark");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Reset your password" })).toBeVisible();
    await expect(main.getByText("Enter the email you signed up with and we'll send you a link.")).toBeVisible();
    await expect(main.getByLabel("Email")).toBeVisible();
    await expect(main.getByRole("button", { name: SEND })).toBeVisible();
  });

  test("an empty and an invalid email show their errors and send nothing", async ({ page }) => {
    let requests = 0;
    await page.route(RESET_ENDPOINT, (route) => {
      requests++;
      return route.abort();
    });
    await page.goto("/forgot-password");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: SEND }).click();
    await expect(main.getByText("Enter your email.")).toBeVisible();
    await expect(main.getByLabel("Email")).toBeFocused();
    await main.getByLabel("Email").fill("nope");
    await main.getByRole("button", { name: SEND }).click();
    await expect(main.getByText("Enter a valid email address.")).toBeVisible();
    expect(requests).toBe(0);
  });

  test("the back link carries a safe returnTo and is plain without one", async ({ page }) => {
    await page.goto("/forgot-password?returnTo=%2Flibrary");
    const link = page.getByRole("main").getByRole("link", { name: "Back to sign in" });
    await expect(link).toHaveAttribute("href", "/sign-in?returnTo=%2Flibrary");
    await page.goto("/forgot-password");
    await expect(link).toHaveAttribute("href", "/sign-in");
  });

  test("a 429 shows the rate limit alert and no success view", async ({ page, baseURL }) => {
    await mockReset(page, baseURL!, 429, { message: "Too many requests" });
    await page.goto("/forgot-password");
    const main = page.getByRole("main");
    await main.getByLabel("Email").fill("ada@e2e.test");
    await main.getByRole("button", { name: SEND }).click();
    await expect(main.getByRole("alert")).toHaveText("Too many attempts. Wait a minute and try again.");
    await expect(main.getByRole("heading", { name: "Check your email" })).toHaveCount(0);
  });

  test("an aborted request shows the offline alert", async ({ page }) => {
    await page.route(RESET_ENDPOINT, (route) => route.abort());
    await page.goto("/forgot-password");
    const main = page.getByRole("main");
    await main.getByLabel("Email").fill("ada@e2e.test");
    await main.getByRole("button", { name: SEND }).click();
    await expect(main.getByRole("alert")).toHaveText("You seem to be offline. Check your connection and try again.");
    await expect(main.getByRole("heading", { name: "Check your email" })).toHaveCount(0);
  });

  test("axe is clean on the empty form", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean while the form shows an error", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("button", { name: SEND }).click();
    await expect(page.getByRole("main").getByText("Enter your email.")).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean on the success view", async ({ page, baseURL }) => {
    await mockReset(page, baseURL!, 200);
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("ada@e2e.test");
    await page.getByRole("button", { name: SEND }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe("signed out, with the API", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });

  // Each submit sends one (logged, undeliverable) email, so this runs once, on desktop.
  test("a known and an unknown email give the same view", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "sends real emails: desktop only");
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    const main = page.getByRole("main");
    const views: string[] = [];
    for (const email of [E2E_USERS.listener.email, "nobody@e2e.test"]) {
      await page.goto("/forgot-password");
      const res = await submitReal(page, email);
      expect(res.status()).toBe(200);
      await expect(main.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
      await expect(
        main.getByText(`If an account exists for ${email}, we've sent a link to reset your password.`),
      ).toBeVisible();
      views.push((await main.innerText()).replaceAll(email, "<email>"));
    }
    expect(views[1]).toBe(views[0]);
    expect(views[0]).toContain("Check your email");
  });
});
