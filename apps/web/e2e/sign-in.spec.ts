import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { authFile, isApiReachable } from "./helpers/auth";
import { E2E_USERS } from "./helpers/users";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

/** Types the credentials into the real form and submits. A 429 is waited out and the form is resubmitted. */
async function submitSignIn(page: Page, user: { email: string; password: string }) {
  for (let attempt = 0; ; attempt++) {
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email") && r.request().method() === "POST"),
      page.getByRole("button", { name: "Sign in" }).click(),
    ]);
    if (res.status() !== 429 || attempt >= 4) return res;
    // Better Auth limits sign-in to a few requests per 10 s, shared with every other spec.
    const retryAfter = Number(res.headers()["x-retry-after"]);
    await new Promise((r) => setTimeout(r, (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10) * 1000));
  }
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test.describe("page (no API needed)", () => {
  test("shows the heading, the title and a column no wider than 400px", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page).toHaveTitle("Sign in · Earmark");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
    await expect(main.getByText("Sign in to keep listening.")).toBeVisible();
    await expect(main.getByLabel("Email")).toBeVisible();
    await expect(main.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: "Sign in" })).toBeVisible();
    const box = await main.getByRole("button", { name: "Sign in" }).boundingBox();
    expect(box!.width).toBeLessThanOrEqual(400);
    await noHorizontalScroll(page);
  });

  test("an empty submit shows both errors, and focuses Email", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Sign in" }).click();
    const main = page.getByRole("main");
    await expect(main.getByText("Enter your email.")).toBeVisible();
    await expect(main.getByText("Enter your password.")).toBeVisible();
    await expect(main.getByLabel("Email")).toBeFocused();
    await expect(main.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(main.getByLabel("Email")).toHaveAccessibleDescription("Enter your email.");
  });

  test("a bad email shows its own error", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("whatever");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("main").getByText("Enter a valid email address.")).toBeVisible();
  });

  test("the show/hide toggle switches the password field", async ({ page }) => {
    await page.goto("/sign-in");
    const password = page.getByLabel("Password", { exact: true });
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });

  test("the forgot and sign-up links carry a safe returnTo", async ({ page }) => {
    await page.goto("/sign-in?returnTo=%2Flibrary");
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password?returnTo=%2Flibrary",
    );
    await expect(main.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/sign-up?returnTo=%2Flibrary",
    );
  });

  test("an unsafe returnTo is dropped from the links", async ({ page }) => {
    await page.goto("/sign-in?returnTo=https%3A%2F%2Fevil.com");
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/forgot-password");
    await expect(main.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/sign-up");
  });

  test("?error=google shows the Google alert", async ({ page }) => {
    await page.goto("/sign-in?error=google");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "Google sign-in didn't work. Try again or use your email.",
    );
  });

  test("axe is clean on the empty form", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    // The dev-only Next overlay is not part of the product (see layout.spec.ts).
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("axe is clean while the form shows field errors", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter your email.")).toBeVisible();
    await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("signed in", () => {
  test.use({ storageState: authFile("listener") });

  test("a signed-in visitor is redirected to a safe returnTo or home", async ({ page }) => {
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    await page.goto("/sign-in");
    await expect(page).toHaveURL(/^[^?#]*\/$/);
    // /library is not built yet, so only the URL is asserted.
    await page.goto("/sign-in?returnTo=%2Flibrary");
    await expect(page).toHaveURL(/\/library$/);
    await page.goto("/sign-in?returnTo=%2F%2Fevil.com");
    await expect(page).toHaveURL(/^http:\/\/localhost:3001\/$/);
  });
});

// These drive the real form against the API. Sign-in is rate-limited (about 3 per 10 s, shared with every
// spec), so they run once, serially, in chromium only.
test.describe("with the API", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "rate-limited API calls: desktop only");
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
  });

  test("a listener signs in from /sign-in?returnTo=/library and lands on /library", async ({ page }) => {
    await page.goto("/sign-in?returnTo=%2Flibrary");
    const res = await submitSignIn(page, E2E_USERS.listener);
    expect(res.status()).toBe(200);
    await expect(page).toHaveURL(/\/library$/);
  });

  test("a wrong password shows the mismatch alert and focuses it", async ({ page }) => {
    await page.goto("/sign-in");
    await submitSignIn(page, { ...E2E_USERS.listener, password: "definitely-wrong-1" });
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toHaveText("That email and password don't match. Try again or reset your password.");
    await expect(alert).toBeFocused();
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test("a banned user sees the suspended alert and stays signed out", async ({ page }) => {
    await page.goto("/sign-in");
    await submitSignIn(page, E2E_USERS.banned);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("This account has been suspended.");
    await expect(page).toHaveURL(/\/sign-in$/);
    // The form signed the banned user out again: the session is gone.
    await expect.poll(async () => (await page.request.get(`${API_URL}/api/me`)).status()).toBe(401);
  });
});
