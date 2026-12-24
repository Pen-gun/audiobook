import { expect, test } from "@playwright/test";
import { hydrated } from "./helpers/hydration";

test.skip(({ isMobile }) => isMobile, "desktop only");

test("a click before the scripts have run is lost (why specs wait for hydrated())", async ({ page }) => {
  let release!: () => void;
  const scriptsMayLoad = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const trigger = page.getByRole("banner").getByRole("button", { name: "Theme" });
  await trigger.click();
  release();
  await hydrated(trigger);
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("hydrated() waits for the scripts, and the first click after it opens the menu", async ({ page }) => {
  let release!: () => void;
  const scriptsMayLoad = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });

  const trigger = page.getByRole("banner").getByRole("button", { name: "Theme" });
  await trigger.waitFor();
  const reactKeys = () =>
    trigger.evaluate((el) => Object.keys(el).filter((k) => k.startsWith("__reactProps$")).length);
  // Server HTML only: the button is there, React is not.
  expect(await reactKeys()).toBe(0);

  let done = false;
  const waiting = hydrated(trigger).then(() => (done = true));
  // Give a helper that returns early time to do so while the scripts are held back.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect(done).toBe(false);

  release();
  await waiting;
  expect(await reactKeys()).toBeGreaterThan(0);
  await trigger.click();
  await expect(page.getByRole("menu")).toBeVisible();
});
