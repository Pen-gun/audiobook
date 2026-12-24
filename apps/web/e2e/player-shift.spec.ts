import { expect, test, type Page } from "@playwright/test";
import { mockChapterAudio } from "./helpers/audio";
import { authFile } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { playBook } from "./helpers/player";

// Playwright hides scrollbars, and with them the shift that hiding one causes.
test.use({
  storageState: authFile("moderator"),
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
});

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "desktop scrollbars only");
});

/** Where the bar's controls are, and whether the page still has its scrollbar. */
const layout = (page: Page) =>
  page.evaluate(() => ({
    pageWidth: document.documentElement.clientWidth,
    controls: Array.from(
      document.querySelectorAll('[aria-label="Audio player"] button, [aria-label="Audio player"] [data-slot=slider]'),
    )
      .filter((el) => el.checkVisibility())
      .map((el) => {
        const { x, width } = el.getBoundingClientRect();
        return { x: Math.round(x), width: Math.round(width) };
      }),
  }));

for (const width of [1024, 1280, 1920]) {
  test(`the player menus move nothing at ${width}px`, async ({ page }) => {
    await skipUnlessApi(page);
    await page.setViewportSize({ width, height: 700 });
    await mockChapterAudio(page);
    await playBook(page);
    await page.addStyleTag({ content: "main { min-height: 2000px }" });
    const bar = page.getByRole("region", { name: "Audio player" });
    await expect(bar.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 10_000 });
    const before = await layout(page);
    expect(before.pageWidth, "the page has a scrollbar").toBeLessThan(width);

    for (const [control, options] of [
      [/^Sleep timer/, ["60 minutes", "End of chapter", "Off"]],
      [/^Playback speed/, ["1.25×", "2.0×"]],
    ] as const) {
      for (const option of options) {
        await bar.getByRole("button", { name: control }).click();
        await expect(page.getByRole("menu")).toBeVisible();
        expect(await layout(page), `${option}: menu open`).toEqual(before);
        await page.getByRole("menuitemradio", { name: option }).click();
        await expect(page.getByRole("menu")).toHaveCount(0);
        expect(await layout(page), `${option}: chosen`).toEqual(before);
      }
    }

    // Sheets do lock the page. The bar stays where it was behind them.
    await bar.getByRole("button", { name: "Chapters" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect((await layout(page)).controls, "chapters open").toEqual(before.controls);
  });
}
