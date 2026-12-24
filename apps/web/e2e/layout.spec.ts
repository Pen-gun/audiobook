import { expect, test } from "@playwright/test";
import { axeViolations } from "./helpers/axe";

for (const url of ["/nope", "/nope/deeper/still", "/e2e-fixtures/not-found"]) {
  test(`404 page keeps the frame for ${url}`, async ({ page }) => {
    const response = await page.goto(url);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
    // The (main) layout supplies the navbar and a single #main landmark around the 404 body.
    await expect(page.locator("header").getByRole("link", { name: "Earmark" })).toBeVisible();
    await expect(page.locator("#main")).toHaveCount(1);
    await expect(page.locator("#main").getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.locator("main")).toHaveCount(1);
  });
}

test("404 page has no axe violations", async ({ page }) => {
  await page.goto("/nope");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test("real routes are not shadowed by the catch-all", async ({ page }) => {
  const response = await page.goto("/dev/design");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Page not found" })).toHaveCount(0);
});

test("error boundary shows fallback and Try again recovers", async ({ page, context }) => {
  await context.addCookies([{ name: "e2e-throw", value: "1", url: "http://localhost:3001" }]);
  await page.goto("/e2e-fixtures/throw");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to home" })).toBeVisible();
  await context.clearCookies({ name: "e2e-throw" });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Recovered" })).toBeVisible();
});

test("focus moves to main on navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#main")).not.toBeFocused();
  await page.getByRole("contentinfo").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.locator("#main")).toBeFocused();
});

test.describe("overlay motion", () => {
  async function openGate(page: import("@playwright/test").Page) {
    await page.route("**/api/me", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ statusCode: 401, data: null, success: false, message: "Unauthorized", errors: [] }),
      }),
    );
    await page.goto("/e2e-fixtures/gate");
    await page.getByRole("button", { name: "Open gate" }).click();
    const dialog = page.locator("[role=dialog]");
    await expect(dialog).toBeVisible();
    return dialog;
  }
  const animationDuration = (dialog: import("@playwright/test").Locator) =>
    dialog.evaluate((el) => getComputedStyle(el).animationDuration);

  test("overlay animation follows the duration-slow token", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await animationDuration(await openGate(page))).toBe("0.32s");
  });

  test("overlay animation is near zero with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const duration = parseFloat(await animationDuration(await openGate(page)));
    expect(duration).toBeLessThanOrEqual(0.01);
  });
});

test.describe("sign-up gate", () => {
  for (const [name, size] of [
    ["desktop", { width: 1280, height: 800 }],
    ["mobile sheet", { width: 390, height: 844 }],
  ] as const) {
    test(`axe is clean with the gate open (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.route("**/api/me", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 401,
            data: null,
            success: false,
            message: "Unauthorized",
            errors: [],
          }),
        }),
      );
      await page.goto("/e2e-fixtures/gate");
      await page.getByRole("button", { name: "Open gate" }).click();
      await expect(page.getByRole("heading", { name: "Sign up to start listening" })).toBeVisible();
      // Let the open animation settle so contrast is measured on final colours.
      await page.locator("[role=dialog][data-state=open]").waitFor({ state: "visible" });
      await page.evaluate(() =>
        Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
      );
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("focus moves to the title, Tab stays inside the sheet, Esc returns focus to the opener", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/me", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ statusCode: 401, data: null, success: false, message: "Unauthorized", errors: [] }),
      }),
    );
    await page.goto("/e2e-fixtures/gate");
    const opener = page.getByRole("button", { name: "Open gate" });
    await opener.click();
    const sheet = page.locator("[role=dialog]");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Sign up to start listening" })).toBeFocused();

    // Four stops (two links, close button) then wrap, never leaving the sheet.
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      seen.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""));
      expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    expect(seen.slice(0, 3)).toEqual(["Sign up free", "Sign in", "Close"]);
    expect(seen[3]).toBe("Sign up free");

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

for (const { width, gutter } of [
  { width: 390, gutter: 16 },
  { width: 768, gutter: 24 },
  { width: 1280, gutter: 32 },
  { width: 1440, gutter: 112 }, // (1440 - 1280) / 2 + 32
]) {
  test(`navbar and footer share their edges at ${width}px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "viewports are set explicitly");
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/nope");
    const header = page.getByRole("banner");
    const actions = (await header.locator("[data-slot=nav-actions]").boundingBox())!;
    expect(actions.x + actions.width).toBe(width - gutter);
    const inFooter = (await page.getByRole("contentinfo").getByRole("link", { name: "Earmark" }).boundingBox())!;
    expect(inFooter.x).toBe(gutter);
    // On phones the menu button comes before the wordmark.
    if (width >= 768) expect((await header.getByRole("link", { name: "Earmark home" }).boundingBox())!.x).toBe(gutter);
  });
}
