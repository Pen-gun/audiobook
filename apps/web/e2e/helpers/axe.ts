import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * Runs axe on the page and returns its violations. The dev-only Next overlay is removed first:
 * its shadow DOM holds a link before the skip link, which makes axe misjudge the skip link.
 * It does not exist in production builds.
 */
export async function axeViolations(page: Page) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  return (await new AxeBuilder({ page }).analyze()).violations;
}
