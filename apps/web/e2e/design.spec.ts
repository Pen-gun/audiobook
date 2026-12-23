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

        {
          for (let i = 0; i < 10; i++) {
            await page.keyboard.press("Tab");
            const ring = await page.evaluate(() => {
              const el = document.activeElement;
              if (!el || el === document.body) return null;
              const cs = getComputedStyle(el);
              return {
                outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
                shadow: cs.boxShadow !== "none",
              };
            });
            expect(ring, `tab stop ${i + 1}`).not.toBeNull();
            expect(ring!.outline || ring!.shadow, `tab stop ${i + 1}`).toBe(true);
          }
        }
      });
    }
  });
}
