import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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
