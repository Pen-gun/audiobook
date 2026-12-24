import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * Runs axe on the page and returns its violations. The dev-only Next overlay is removed first:
 * its shadow DOM holds a link before the skip link, which makes axe misjudge the skip link.
 * It does not exist in production builds.
 * `within` limits the run to one part: an open menu hides the rest of the page from assistive technology, and
 * axe would then report a page without a heading.
 */
export async function axeViolations(page: Page, within?: string) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  const axe = new AxeBuilder({ page });
  return (await (within ? axe.include(within) : axe).analyze()).violations;
}
