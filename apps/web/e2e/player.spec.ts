import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockChapterAudio } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";

const FIXTURE = "/e2e-fixtures/player";
const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

async function skipUnlessApi(page: Page) {
  test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
}

async function startPlaying(page: Page) {
  await mockChapterAudio(page);
  await page.goto(FIXTURE);
  await page.getByRole("button", { name: "Play book" }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 10_000 });
}

test.describe("listener", () => {
  test.use({ storageState: authFile("listener") });
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop player flows run in the chromium project");
  });

  // The listener describe is chromium only: the mobile project signs in as the same listener, and two
  // projects writing one user's progress at once would race the reset and the position check.
  test("listener plays and resumes", async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await skipUnlessApi(page);
    const book = await (await page.request.get(`${API_URL}/api/books/the-silent-signal`)).json();
    const bookId: string = book.data.book.id;
    const firstChapterId: string = book.data.book.chapters[0].id;
    // Reset the saved position (the API has no delete route) so a re-run cannot pass on old progress.
    const reset = await page.request.put(`${API_URL}/api/progress/${bookId}`, {
      headers: { Origin: new URL(baseURL!).origin },
      data: { chapterId: firstChapterId, positionSec: 0 },
    });
    expect(reset.ok()).toBe(true);
    const savedPosition = async () => {
      const res = await page.request.get(`${API_URL}/api/progress/${bookId}`);
      return (await res.json()).data?.progress?.positionSec ?? 0;
    };
    expect(await savedPosition()).toBe(0);
    await startPlaying(page);

    // The interval PUT fires every 15 s while playing.
    await expect.poll(savedPosition, { timeout: 25_000, intervals: [1_000] }).toBeGreaterThan(0);
  });

  test("space toggles", async ({ page }) => {
    await skipUnlessApi(page);
    await startPlaying(page);
    // The Play click leaves focus on a button; move it to the body so the global shortcut applies.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  });
});

test.describe("unverified", () => {
  test.use({ storageState: authFile("unverified") });

  test("unverified sees verify dialog", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop project only");
    await skipUnlessApi(page);
    await page.goto(FIXTURE);
    await page.getByRole("button", { name: "Play book" }).click();
    await expect(page.getByRole("heading", { name: "Verify your email to listen" })).toBeVisible();
  });
});

test.describe("mobile", () => {
  test.use({ storageState: authFile("listener"), viewport: { width: 390, height: 844 } });

  test("mobile expanded player", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mobile project only");
    await skipUnlessApi(page);
    await startPlaying(page);

    await page.getByRole("button", { name: "Open player" }).click();
    const dialog = page.getByRole("dialog", { name: "Player" });
    await expect(dialog).toBeVisible();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));

    // Every control in the expanded player is at least 44px tall and wide on a 390px phone.
    for (const button of await dialog.getByRole("button").all()) {
      if (!(await button.isVisible())) continue;
      const box = await button.boundingBox();
      const name = (await button.getAttribute("aria-label")) ?? (await button.innerText());
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
    }

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await dialog.getByRole("button", { name: "Chapters" }).click();
    const chapters = page.getByRole("dialog", { name: "Chapters" });
    await expect(chapters).toBeVisible();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    const chapterResults = await new AxeBuilder({ page }).analyze();
    expect(chapterResults.violations).toEqual([]);
  });

  test("the phone player can be closed from the expanded view", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mobile project only");
    await skipUnlessApi(page);
    await startPlaying(page);
    await page.getByRole("button", { name: "Open player" }).click();
    await page.getByRole("dialog", { name: "Player" }).getByRole("button", { name: "Close player" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Audio player" })).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelector("audio")!.paused)).toBe(true);
    // The sheet went away together with the player: the page must be usable again.
    await page.getByRole("button", { name: "Play book" }).click();
    await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
  });
});
