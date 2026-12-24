import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { skipUnlessApi } from "./helpers/api";
import { lightestPixel } from "./helpers/luminance";

const widths = [1440, 768, 390] as const;

for (const width of widths) {
  test.describe(`design page @${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const scheme of ["light", "dark"] as const) {
      test(`design page ${scheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.addInitScript((s) => localStorage.setItem("theme", s), scheme);
        await page.goto("/dev/design");
        await expect(page.locator("html")).toHaveClass(scheme === "dark" ? /dark/ : /^((?!dark).)*$/);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        );
        expect(overflow).toBe(true);

        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations).toEqual([]);

        await page.screenshot({
          path: `test-results/design-${width}-${scheme}.png`,
          fullPage: true,
        });

        for (let i = 0; i < 10; i++) {
          await page.keyboard.press("Tab");
          const probe = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || el === document.body) return null;
            const read = () => {
              const cs = getComputedStyle(el);
              return {
                outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
                outlineColor: cs.outlineColor,
                boxShadow: cs.boxShadow,
              };
            };
            const ringRaw = getComputedStyle(document.documentElement).getPropertyValue("--ring").trim();
            const swatch = document.createElement("span");
            swatch.style.color = ringRaw;
            document.body.appendChild(swatch);
            const ring = getComputedStyle(swatch).color;
            swatch.remove();
            const name = el.getAttribute("aria-label") || el.textContent?.trim() || "";
            const identity = `${el.getAttribute("role") ?? el.tagName.toLowerCase()} "${name}"`;
            const focused = read();
            el.blur();
            const blurred = read();
            el.focus();
            return { identity, ring, focused, blurred };
          });
          expect(probe, `tab stop ${i + 1}`).not.toBeNull();
          const { identity, ring, focused, blurred } = probe!;
          const label = `tab stop ${i + 1}: ${identity}`;
          expect(
            focused.outline !== blurred.outline || focused.boxShadow !== blurred.boxShadow,
            `${label} focus style must differ from blurred`,
          ).toBe(true);
          expect(
            focused.outlineColor.includes(ring) || focused.boxShadow.includes(ring),
            `${label} must use the --ring colour (${ring}); got ${focused.outline} / ${focused.boxShadow}`,
          ).toBe(true);
        }
      });
    }
  });
}

// A skeleton tile must be as tall as the tallest real tile (two-line title, one author line, no progress),
// or every row jumps when data arrives. jsdom has no layout, so this is measured here.
for (const width of widths) {
  test(`skeleton tile height matches a real tile @${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/design");
    const tileHeight = (row: string) =>
      page
        .getByRole("region", { name: row })
        .getByRole("listitem")
        .first()
        .evaluate((li) => li.getBoundingClientRect().height);
    // Line heights depend on the fonts, so wait for them.
    await page.evaluate(() => document.fonts.ready);
    const real = await tileHeight("Two-line titles");
    const skeleton = await tileHeight("Loading");
    console.log(`@${width} real ${real} skeleton ${skeleton}`);
    expect(Math.abs(real - skeleton)).toBeLessThan(1);
  });
}

// Every `cover-surface` text and control colour is checked against #4d4d4d, so no backdrop may be lighter than that,
// whatever the cover. Only a browser can tell: the limit comes from CSS filters, a blur and a scrim together.
test.describe("cover backdrop is never lighter than #4d4d4d", () => {
  const LIMIT = 0.0743; // the relative luminance of #4d4d4d, rounded up

  /** Leaves only the backdrops, so that no text or cover is measured. */
  const onlyBackdrops = (page: Page) =>
    page.addStyleTag({
      content: `nextjs-portal { display: none }
        .cover-surface > :not([aria-hidden=true]), .cover-surface ~ * { visibility: hidden }`,
    });

  const rect = (fill: string, width = 64) => `<rect width="${width}" height="64" fill="${fill}"/>`;
  const covers = {
    white: rect("#fff"),
    yellow: rect("#ff0"),
    cyan: rect("#0ff"),
    green: rect("#0f0"),
    red: rect("#f00"),
    "half white, half black": rect("#fff") + rect("#000", 32),
  };
  for (const [name, shapes] of Object.entries(covers)) {
    test(`${name} cover`, async ({ page }) => {
      await skipUnlessApi(page);
      await page.route("**/_next/image*", (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">${shapes}</svg>`,
        }),
      );
      await page.goto("/");
      const hero = page.locator(".cover-surface");
      const image = hero.getByTestId("backdrop-layer").locator("img");
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      await onlyBackdrops(page);
      const { luminance, rgb } = await lightestPixel(hero);
      console.log(`backdrop ${name}: ${luminance.toFixed(4)} (${rgb})`);
      expect(luminance).toBeLessThanOrEqual(LIMIT);
      // The cover did show: without one the backdrop is darker than this.
      expect(luminance).toBeGreaterThan(0.01);
    });
  }

  test("books without art, in every palette", async ({ page }) => {
    await page.goto("/dev/design");
    await onlyBackdrops(page);
    // As large as a hero: in a small box the blur mixes in the dark edges.
    await page.addStyleTag({
      content: `[data-testid=backdrop-palette-sample] {
        position: fixed; inset: 0; z-index: 100; height: auto; border-radius: 0; display: none; visibility: visible !important }`,
    });
    const samples = page.getByTestId("backdrop-palette-sample");
    const count = await samples.count();
    expect(count).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < count; i++) {
      const sample = samples.nth(i);
      await sample.evaluate((el) => (el.style.display = "block"));
      const { luminance, rgb } = await lightestPixel(sample);
      console.log(`backdrop palette ${i + 1}: ${luminance.toFixed(4)} (${rgb})`);
      expect(luminance, `palette ${i + 1}`).toBeLessThanOrEqual(LIMIT);
      await sample.evaluate((el) => (el.style.display = "none"));
    }
  });
});
