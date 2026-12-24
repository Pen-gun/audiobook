import { expect, test, type Page } from "@playwright/test";
import { mockChapterAudio } from "./helpers/audio";
import { authFile } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { playBook } from "./helpers/player";

// Not the listener: player.spec.ts asserts on the listener's saved progress in parallel.
test.use({ storageState: authFile("moderator") });

async function startPlaying(page: Page) {
  await skipUnlessApi(page);
  await mockChapterAudio(page);
  await playBook(page);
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

for (const { width, height, project, retry } of [
  { width: 900, height: 500, project: "chromium", retry: false },
  { width: 390, height: 844, project: "mobile", retry: false },
  { width: 320, height: 568, project: "mobile", retry: true },
]) {
  test(`every full player control can be reached at ${width}x${height}${retry ? ", after a failure" : ""}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== project, `${project} project only`);
    await page.setViewportSize({ width, height });
    await startPlaying(page);
    await page.getByRole("button", { name: "Open player" }).click();
    const dialog = page.getByRole("dialog", { name: "Player" });
    if (retry) {
      await page.route("**/api/chapters/*/stream", (route) => route.abort());
      await dialog.getByRole("button", { name: "Next chapter" }).click();
      await expect(dialog.getByRole("button", { name: "Couldn't play · Try again" })).toBeVisible();
    }
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));

    const controls = await dialog.locator("button, [role=slider]").filter({ visible: true }).all();
    // Two in the top row, seek, five transport, speed, sleep, bookmark, Chapters; desktop adds mute and volume.
    expect(controls).toHaveLength((project === "chromium" ? 14 : 12) + (retry ? 1 : 0));
    for (const control of controls) {
      await control.scrollIntoViewIfNeeded();
      const label = (await control.getAttribute("aria-label")) ?? (await control.innerText());
      await expect(control, label).toBeInViewport({ ratio: 1 });
    }
    const wide = await dialog.evaluate((el) =>
      [el, ...el.querySelectorAll<HTMLElement>("[data-testid=player-scroll]")].filter((n) => n.scrollWidth > n.clientWidth).length,
    );
    expect(wide).toBe(0);
    expect(await axeViolations(page, "[role=dialog]")).toEqual([]);
  });
}

for (const { name, width, project } of [
  { name: "phone", width: 390, project: "mobile" },
  { name: "desktop", width: 1280, project: "chromium" },
]) {
  test(`toasts sit above the player on ${name}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== project, `${project} project only`);
    await page.setViewportSize({ width, height: 844 });
    await startPlaying(page);
    // A chapter without audio is the quickest real toast.
    await page.route("**/api/chapters/*/stream", (route) =>
      route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ statusCode: 404, data: null, message: "No audio", success: false, code: "AUDIO_MISSING" }),
      }),
    );
    // The page shortcut works on both layouts; the phone bar has no Next button.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Shift+ArrowRight");
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "This chapter has no audio yet." });
    await expect(toast).toBeVisible();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    const bar = (await page.getByRole("region", { name: "Audio player" }).boundingBox())!;
    const box = (await toast.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    expect(bar.y - (box.y + box.height)).toBeLessThanOrEqual(24);
  });
}
