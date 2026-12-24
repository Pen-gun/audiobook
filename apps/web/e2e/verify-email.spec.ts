import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { axeViolations } from "./helpers/axe";
import { authFile, EMPTY_STORAGE_STATE, isApiReachable, waitOutRateLimit } from "./helpers/auth";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

// Real verification tokens are signed by the API and cannot be read here, so the success path is covered
// by Vitest. A bogus token reaches the real API and comes back as a 4xx, which is the expired view.

test.describe("page (no API needed)", () => {
  test("no token: the incomplete view, the title, and no request to verify", async ({ page }) => {
    let verifyRequests = 0;
    await page.route(/\/api\/auth\/verify-email/, (route) => {
      verifyRequests++;
      return route.abort();
    });
    await page.goto("/verify-email");
    await expect(page).toHaveTitle("Verify email · Earmark");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "This link is incomplete" })).toBeVisible();
    await expect(main.getByText("Open the link from your email again, or send yourself a new one.")).toBeVisible();
    expect(verifyRequests).toBe(0);
    expect(await axeViolations(page)).toEqual([]);
  });

  test("a failed request shows the network view, and Try again asks again", async ({ page }) => {
    let verifyRequests = 0;
    await page.route(/\/api\/auth\/verify-email/, (route) => {
      verifyRequests++;
      return route.abort();
    });
    await page.goto("/verify-email?token=bogus");
    const main = page.getByRole("main");
    const heading = main.getByRole("heading", { level: 1, name: "We couldn't verify your email" });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(main.getByText("Check your connection and try again.")).toBeVisible();
    expect(verifyRequests).toBe(1);
    expect(await axeViolations(page)).toEqual([]);

    await main.getByRole("button", { name: "Try again" }).click();
    await expect(heading).toBeVisible();
    await expect.poll(() => verifyRequests).toBe(2);
  });
});

test.describe("signed out, with the API", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });

  test("a bogus token shows the expired view with Sign in", async ({ page }) => {
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    await page.goto("/verify-email?token=bogus");
    const main = page.getByRole("main");
    const heading = main.getByRole("heading", { level: 1, name: "This link has expired" });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(
      main.getByText("Verification links work once and expire after a while. Send yourself a new one."),
    ).toBeVisible();
    await expect(main.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?returnTo=%2F");
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe("unverified user, with the API", () => {
  test.use({ storageState: authFile("unverified") });

  // Resending sends one (logged, undeliverable) email, so it runs once, on desktop.
  test("a bogus token offers Send a new link, then Email sent", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "sends a real email: desktop only");
    test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
    await page.goto("/verify-email?token=bogus");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "This link has expired" })).toBeVisible();
    await resend(page);
    await expect(main.getByRole("button", { name: "Email sent" })).toBeDisabled();
    expect(await axeViolations(page)).toEqual([]);
  });
});

/** Clicks Send a new link. A 429 is waited out and the click repeated. */
async function resend(page: Page) {
  const button = page.getByRole("main").getByRole("button", { name: "Send a new link" });
  for (let attempt = 0; ; attempt++) {
    const [res] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith("/api/auth/send-verification-email") && r.request().method() === "POST",
      ),
      button.click(),
    ]);
    if (attempt >= 4 || !(await waitOutRateLimit(res))) {
      expect(res.status()).toBe(200);
      return;
    }
  }
}
