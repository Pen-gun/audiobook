import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockStreamUrl, startFaultyAudioServer } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";

// Audio behaviour that only a real media element shows: errors, stalls, pauses and seeks.

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

// Not the listener: player.spec.ts asserts on the listener's saved progress in parallel.
test.use({ storageState: authFile("moderator") });

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the engine is the same on every viewport");
  test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
});

const bar = (page: Page) => page.getByRole("region", { name: "Audio player" });
const button = (page: Page, name: string) => bar(page).getByRole("button", { name, exact: true });

/** Starts the demo book from the saved position given here; the real progress row is never read. */
async function play(page: Page, resume: { order: number; positionSec: number } = { order: 0, positionSec: 0 }) {
  const res = await (await page.request.get(`${API_URL}/api/books/the-silent-signal`)).json();
  const chapters: { id: string }[] = res.data.book.chapters;
  const chapterId = chapters.at(resume.order)!.id;
  await page.route("**/api/progress/*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 200,
            data: { progress: { chapterId, positionSec: resume.positionSec, completedAt: null } },
            message: "OK",
            success: true,
          }),
        })
      : route.continue(),
  );
  await page.goto("/e2e-fixtures/player");
  await page.getByRole("button", { name: "Play book" }).click();
  await expect(bar(page)).toBeVisible();
  return { chapters };
}

test("a stream that keeps failing is refreshed once, then shows the error", async ({ page }) => {
  const server = await startFaultyAudioServer("drop", 1);
  try {
    const requests = await mockStreamUrl(page, server.url);
    await play(page);
    await expect(bar(page).getByRole("button", { name: "Couldn't play · Try again" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("We couldn't play this chapter. Try again.")).toBeVisible();
    expect(requests).toHaveLength(2);

    // Retrying is a user action: it gets its own refresh, and no more.
    await button(page, "Play").click();
    await expect(button(page, "Pause")).toBeVisible();
    await expect(bar(page).getByRole("button", { name: "Couldn't play · Try again" })).toBeVisible({ timeout: 20_000 });
    expect(requests).toHaveLength(4);
  } finally {
    await server.close();
  }
});
