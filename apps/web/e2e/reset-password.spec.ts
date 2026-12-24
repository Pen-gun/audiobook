import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { axeViolations } from "./helpers/axe";
import { EMPTY_STORAGE_STATE, isApiReachable, waitOutRateLimit } from "./helpers/auth";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;
const RESET_ENDPOINT = /\/api\/auth\/reset-password/;
const EXPIRED = "This reset link has expired";
const SUCCESS = "Your password has been changed";
const SUBMIT = "Change password";
const VALID = "a-long-enough-password";

/** Answers the reset request with a fixed status; the browser calls the API cross-origin, so CORS and the preflight are answered too. */
async function mockReset(page: Page, baseURL: string, status: number, body: object = { status: true }) {
  const cors = {
    "access-control-allow-origin": new URL(baseURL).origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS",
  };
  await page.route(RESET_ENDPOINT, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: cors })
      : route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) }),
  );
}

async function fillAndSubmit(page: Page, password: string, confirm = password) {
  const main = page.getByRole("main");
  await main.getByLabel("New password", { exact: true }).fill(password);
  await main.getByLabel("Confirm new password").fill(confirm);
  await main.getByRole("button", { name: SUBMIT }).click();
}

function expectExpiredView(page: Page) {
  const main = page.getByRole("main");
  return Promise.all([
    expect(main.getByRole("heading", { level: 1, name: EXPIRED })).toBeVisible(),
    expect(main.getByText("Reset links work once and expire after a while. Request a new one.")).toBeVisible(),
    expect(main.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password"),
    expect(main.getByRole("button", { name: SUBMIT })).toHaveCount(0),
    expect(main.getByLabel("New password", { exact: true })).toHaveCount(0),
  ]);
}

test.describe("page (no API needed)", () => {
  test("shows the form and the document title when the link has a token", async ({ page }) => {
    await page.goto("/reset-password?token=abc");
    await expect(page).toHaveTitle("New password · Earmark");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
    await expect(main.getByText("At least 8 characters.")).toBeVisible();
    await expect(main.getByLabel("New password", { exact: true })).toHaveAttribute("autocomplete", "new-password");
    await expect(main.getByLabel("Confirm new password")).toBeVisible();
    await expect(main.getByRole("button", { name: SUBMIT })).toBeVisible();
  });

  test("no token shows the expired view and no form", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page).toHaveTitle("New password · Earmark");
    await expectExpiredView(page);
  });

  test("an empty token shows the expired view", async ({ page }) => {
    await page.goto("/reset-password?token=");
    await expectExpiredView(page);
  });

  test("?error=INVALID_TOKEN shows the expired view even with a token", async ({ page }) => {
    await page.goto("/reset-password?error=INVALID_TOKEN&token=abc");
    await expectExpiredView(page);
  });

  test("a short password and a mismatch show their errors and send nothing", async ({ page }) => {
    let requests = 0;
    await page.route(RESET_ENDPOINT, (route) => {
      requests++;
      return route.abort();
    });
    await page.goto("/reset-password?token=abc");
    const main = page.getByRole("main");
    await fillAndSubmit(page, "short");
    await expect(main.getByText("Use at least 8 characters.")).toBeVisible();
    await expect(main.getByLabel("New password", { exact: true })).toBeFocused();
    await fillAndSubmit(page, VALID, "something-else-entirely");
    await expect(main.getByText("The passwords don't match.")).toBeVisible();
    expect(requests).toBe(0);
  });

  test("a successful reset shows the success view with a link to sign in", async ({ page, baseURL }) => {
    await mockReset(page, baseURL!, 200);
    await page.goto("/reset-password?token=abc");
    await fillAndSubmit(page, VALID);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: SUCCESS })).toBeFocused();
    await expect(main.getByText("Sign in with your new password.")).toBeVisible();
    await expect(main.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    await expect(main.getByRole("button", { name: SUBMIT })).toHaveCount(0);
  });

  test("axe is clean on the form", async ({ page }) => {
    await page.goto("/reset-password?token=abc");
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean while the form shows errors", async ({ page }) => {
    await page.goto("/reset-password?token=abc");
    await fillAndSubmit(page, "short", "other");
    await expect(page.getByRole("main").getByText("Use at least 8 characters.")).toBeVisible();
    await expect(page.getByRole("main").getByText("The passwords don't match.")).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean on the expired view", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { level: 1, name: EXPIRED })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  test("axe is clean on the success view", async ({ page, baseURL }) => {
    await mockReset(page, baseURL!, 200);
    await page.goto("/reset-password?token=abc");
    await fillAndSubmit(page, VALID);
    await expect(page.getByRole("heading", { level: 1, name: SUCCESS })).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe("signed out, with the API", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });

  // A bogus token cannot change any account, so no fixture user is touched.
  test("a bogus token with a valid password shows the expired view", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "one real request is enough: desktop only");
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    await page.goto("/reset-password?token=bogus");
    const main = page.getByRole("main");
    for (let attempt = 0; ; attempt++) {
      await main.getByLabel("New password", { exact: true }).fill(VALID);
      await main.getByLabel("Confirm new password").fill(VALID);
      const [res] = await Promise.all([
        page.waitForResponse((r) => RESET_ENDPOINT.test(r.url()) && r.request().method() === "POST"),
        main.getByRole("button", { name: SUBMIT }).click(),
      ]);
      if (attempt >= 4 || !(await waitOutRateLimit(res))) {
        expect(res.status()).toBe(400);
        break;
      }
    }
    await expectExpiredView(page);
  });
});
