import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockChapterAudio, mockStreamUrl, SILENCE_URL, startFaultyAudioServer } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";
import { playBook } from "./helpers/player";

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

test("a stream that keeps failing is refreshed once, then shows the error", async ({ page }) => {
  const server = await startFaultyAudioServer("drop", 30);
  try {
    const requests = await mockStreamUrl(page, server.url);
    // Far enough in that metadata loads and playback starts before each failure.
    await playBook(page, { order: 0, positionSec: 27 });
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

test("a pause from outside the page shows as paused, and Play resumes", async ({ page }) => {
  await mockChapterAudio(page);
  await playBook(page);
  await expect(button(page, "Pause")).not.toHaveAttribute("aria-busy");
  // What the browser does when headphones are unplugged or another app takes the audio focus.
  await page.evaluate(() => document.querySelector("audio")!.pause());
  await expect(button(page, "Play")).toBeVisible();
  await button(page, "Play").click();
  await expect(button(page, "Pause")).toBeVisible();
  expect(await page.evaluate(() => document.querySelector("audio")!.paused)).toBe(false);
});

test("a stalled stream shows as loading, can be paused, and recovers", async ({ page }) => {
  const server = await startFaultyAudioServer("stall", 30);
  try {
    await mockStreamUrl(page, server.url);
    await playBook(page, { order: 0, positionSec: 26 });
    await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(26.2);
    await expect(button(page, "Pause")).toHaveAttribute("aria-busy", "true", { timeout: 15_000 });
    await button(page, "Pause").click();
    await expect(button(page, "Play")).toBeVisible();
    await expect(button(page, "Play")).not.toHaveAttribute("aria-busy");
    await button(page, "Play").click();
    await expect(button(page, "Pause")).toHaveAttribute("aria-busy", "true");
    server.release();
    await expect(button(page, "Pause")).not.toHaveAttribute("aria-busy", { timeout: 15_000 });
    await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(30.5);
  } finally {
    await server.close();
  }
});

test("the end of a chapter still advances and keeps playing", async ({ page }) => {
  await mockChapterAudio(page);
  await playBook(page, { order: 0, positionSec: 58 });
  await expect(bar(page).getByText(/^Ch\. 2 ·/)).toBeVisible({ timeout: 15_000 });
  await expect(button(page, "Pause")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(0.5);
});

test("Back 15 after the book finished continues from there, not from chapter 1", async ({ page }) => {
  await mockChapterAudio(page);
  const { chapters } = await playBook(page, { order: -1, positionSec: 58 });
  await expect(bar(page).getByText("Finished")).toBeVisible({ timeout: 15_000 });
  await button(page, "Back 15 seconds").click();
  await expect(bar(page).getByText("Finished")).toHaveCount(0);
  await expect(button(page, "Play")).toBeVisible();

  const saved = page.waitForRequest((r) => r.method() === "PUT" && r.url().includes("/api/progress/"));
  await button(page, "Play").click();
  expect((await saved).postDataJSON()).toMatchObject({ chapterId: chapters.at(-1)!.id });
  await expect(bar(page).getByText(`Ch. ${chapters.length} ·`, { exact: false })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(45.2);
});

test("Play after pausing and skipping to the end goes to the next chapter", async ({ page }) => {
  await mockChapterAudio(page);
  const { chapters } = await playBook(page, { order: 0, positionSec: 45 });
  await expect(button(page, "Pause")).not.toHaveAttribute("aria-busy");
  await button(page, "Pause").click();
  await button(page, "Forward 30 seconds").click();
  await expect(bar(page).getByText("1:00", { exact: true })).toHaveCount(2); // position and length
  await expect(bar(page).getByText(/^Ch\. 1 ·/)).toBeVisible();

  const saves: { chapterId: string; positionSec: number }[] = [];
  page.on("request", (r) => {
    if (r.method() === "PUT" && r.url().includes("/api/progress/")) saves.push(r.postDataJSON());
  });
  await button(page, "Play").click();
  await expect(bar(page).getByText(/^Ch\. 2 ·/)).toBeVisible();
  await expect(button(page, "Pause")).not.toHaveAttribute("aria-busy");
  await expect.poll(() => page.evaluate(() => document.querySelector("audio")!.currentTime)).toBeGreaterThan(0.5);
  expect(saves).toContainEqual({ chapterId: chapters[1]!.id, positionSec: 0 });
  expect(saves).not.toContainEqual({ chapterId: chapters[0]!.id, positionSec: 0 });
});

test("a skip while the chapter loads is kept, and nothing plays before it is applied", async ({ page }) => {
  await mockChapterAudio(page);
  await mockStreamUrl(page, SILENCE_URL, 1500); // the later route wins: the same audio, but a slow URL
  await page.addInitScript(() => {
    const started: number[] = [];
    Object.assign(window, { started });
    document.addEventListener("playing", (e) => started.push((e.target as HTMLAudioElement).currentTime), true);
  });
  await playBook(page, { order: 0, positionSec: 10 });
  await expect(button(page, "Pause")).toHaveAttribute("aria-busy", "true");
  await button(page, "Forward 30 seconds").click();
  await expect(button(page, "Pause")).not.toHaveAttribute("aria-busy", { timeout: 10_000 });
  const [first, now] = await page.evaluate(() => [
    (window as unknown as { started: number[] }).started[0]!,
    document.querySelector("audio")!.currentTime,
  ]);
  expect(first).toBeGreaterThanOrEqual(39.9);
  expect(now).toBeGreaterThanOrEqual(39.9);
  await expect(bar(page).getByText(/^0:4\d$/)).toBeVisible();
});
