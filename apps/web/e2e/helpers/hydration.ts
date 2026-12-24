import type { Locator } from "@playwright/test";

/**
 * Waits until React has attached to the element (its DOM node carries a `__reactProps$…` key), then until the
 * effects of that commit have run. Server HTML shows controls before their handlers exist, and an event fired in
 * that window is lost, so wait here before the first click or key press on a client-only control right after `goto`.
 * Without the second step a keyboard open of a Radix menu can race its effects (it then focuses the menu, not its
 * first item).
 */
export async function hydrated(locator: Locator): Promise<void> {
  const handle = await locator.first().elementHandle();
  const page = locator.page();
  await page.waitForFunction((el) => el !== null && Object.keys(el).some((k) => k.startsWith("__reactProps$")), handle);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
}
