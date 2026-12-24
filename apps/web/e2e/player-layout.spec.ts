import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockChapterAudio } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";

const API_DOWN = `API not reachable at ${API_URL}; start it with pnpm --filter @audiobook/api dev`;

// Not the listener: player.spec.ts asserts on the listener's saved progress in parallel.
test.use({ storageState: authFile("moderator") });

async function startPlaying(page: Page) {
  test.skip(!(await isApiReachable(page)) && !process.env.CI, API_DOWN);
  await mockChapterAudio(page);
  await page.goto("/e2e-fixtures/player");
  await page.getByRole("button", { name: "Play book" }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 10_000 });
}

/** Picks a menu option from a bar control, when the bar has that control at this width. */
async function choose(page: Page, control: RegExp, option: string) {
  const trigger = page.getByRole("region", { name: "Audio player" }).getByRole("button", { name: control });
  if (!(await trigger.isVisible())) return;
  await trigger.click();
  await page.getByRole("menuitemradio", { name: option }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test.describe("desktop bar", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "viewports are set explicitly");
  });

  for (const width of [768, 1024, 1280, 1440]) {
    test(`fits at ${width}px with the widest labels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await startPlaying(page);
      await choose(page, /^Playback speed/, "1.25×");
      await choose(page, /^Sleep timer/, "End of chapter");

      const bar = page.getByRole("region", { name: "Audio player" });
      for (const name of ["Chapters", "Open player", "Close player", "Back 15 seconds", "Forward 30 seconds"]) {
        await expect(bar.getByRole("button", { name })).toBeVisible();
      }
      const boxes = await bar.evaluate((el) =>
        Array.from(el.querySelectorAll<HTMLElement>("button, [data-slot=slider], p, span.tabular-nums"))
          .filter((node) => node.checkVisibility() && !node.parentElement!.closest("button"))
          .map((node) => {
            const { left, right, top, bottom } = node.getBoundingClientRect();
            const name = node.getAttribute("aria-label") ?? node.textContent ?? "";
            return { name: name || node.dataset.slot!, left, right, top, bottom };
          }),
      );
      expect(boxes.length).toBeGreaterThan(10);

      const problems: string[] = [];
      boxes.forEach((a, i) => {
        if (a.left < 0 || a.right > width || a.top < 720 || a.bottom > 800) problems.push(`${a.name} is off the bar`);
        for (const b of boxes.slice(i + 1)) {
          // Half a pixel of tolerance for fractional layout.
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
            problems.push(`${a.name} overlaps ${b.name}`);
          }
        }
      });
      expect(problems).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("tools missing from a narrow bar are in the expanded player", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await startPlaying(page);
    await page.getByRole("button", { name: "Open player" }).click();
    const dialog = page.getByRole("dialog", { name: "Player" });
    for (const name of [/^Playback speed/, "Sleep timer", "Add bookmark", "Mute", "Chapters"]) {
      await expect(dialog.getByRole("button", { name })).toBeVisible();
    }
    await expect(dialog.getByRole("slider", { name: "Volume" })).toBeVisible();
  });
});
