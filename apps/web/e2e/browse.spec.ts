import { expect, test, type Locator, type Page } from "@playwright/test";
import { isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const main = (page: Page) => page.getByRole("main");
const results = (page: Page) => main(page).getByRole("list", { name: "Search results" });
const searchField = (page: Page) => main(page).getByRole("searchbox", { name: "Search books" });
const filterButton = (page: Page, name: string) => main(page).getByRole("button", { name: new RegExp(`^${name}`) });
const chip = (page: Page, name: string) => main(page).getByRole("button", { name: `Remove filter ${name}` });

async function openBrowse(page: Page, query = "") {
  await page.goto(`/browse${query}`);
  await hydrated(searchField(page));
}

async function pickGenre(page: Page, name: string) {
  await filterButton(page, "Genre").click();
  await page.getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await expect(chip(page, name)).toBeVisible();
}

async function withTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
}

/** Waits for the tiles, so the skeleton is gone before anything is measured. */
async function tilesLoaded(page: Page) {
  await expect(results(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(results(page).getByRole("link").first()).toBeVisible();
}

const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);
/** Two frames: whatever the page does in response to what the test just did has had its turn. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

test.describe("with the API", () => {
  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("navbar search reaches browse", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "the navbar search field is desktop only");
    await page.goto("/");
    const field = page.getByRole("banner").getByRole("searchbox", { name: "Search" });
    await hydrated(field);
    await field.fill("signal");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/browse\?q=signal$/);
    await expect(results(page).getByRole("link", { name: /The Silent Signal/ })).toBeVisible();
  });

  test("special characters survive the navbar search, a reload and Back", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "the navbar search field is desktop only");
    const text = 'a & b "c++"';
    await page.goto("/");
    const field = page.getByRole("banner").getByRole("searchbox", { name: "Search" });
    await hydrated(field);
    await field.fill(text);
    await field.press("Enter");
    await expect(searchField(page)).toHaveValue(text);
    const q = () => new URL(page.url()).searchParams.get("q");
    expect(q()).toBe(text);

    await page.reload();
    await hydrated(searchField(page));
    await expect(searchField(page)).toHaveValue(text);
    expect(q()).toBe(text);

    await pickGenre(page, "Mystery");
    await page.goBack();
    await expect(chip(page, "Mystery")).toHaveCount(0);
    await expect(searchField(page)).toHaveValue(text);
    expect(q()).toBe(text);
    await expect(main(page).getByText(`Results for "${text}"`)).toBeVisible();
  });

  test("a genre filter survives a reload", async ({ page }) => {
    await openBrowse(page);
    await tilesLoaded(page);
    // Desktop uses the popovers, the phone the sheet.
    if (await filterButton(page, "Genre").isVisible()) await pickGenre(page, "Mystery");
    else {
      await main(page).getByRole("button", { name: /^Filters/ }).click();
      await page.getByRole("dialog", { name: "Filters" }).getByRole("radio", { name: /^Mystery/ }).click();
      await page.getByRole("button", { name: "Show results" }).click();
    }
    await expect(chip(page, "Mystery")).toBeVisible();
    await page.reload();
    await expect(chip(page, "Mystery")).toBeVisible();
    expect(new URL(page.url()).searchParams.get("genre")).toBe("mystery");
  });

  test("Back restores the previous filter", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "uses the desktop popovers");
    await openBrowse(page);
    await pickGenre(page, "Mystery");
    await pickGenre(page, "Science Fiction");
    await expect(chip(page, "Mystery")).toHaveCount(0);
    await page.goBack();
    await expect(chip(page, "Mystery")).toBeVisible();
    await expect(chip(page, "Science Fiction")).toHaveCount(0);
  });

  test("the sort menu opens below its trigger, at least as wide", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop only");
    await openBrowse(page);
    const trigger = main(page).getByRole("combobox", { name: "Sort" });
    const t = await trigger.boundingBox();
    const size = (l: Locator) => l.evaluate((el) => getComputedStyle(el).fontSize);
    const [triggerSize, filterSize] = [await size(trigger), await size(filterButton(page, "Genre"))];
    await trigger.click();
    const menu = page.getByRole("listbox");
    await expect(menu).toBeVisible();
    // Measure once the open animation (a slight zoom) is over.
    await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const m = await menu.boundingBox();
    expect(m!.y).toBeGreaterThanOrEqual(t!.y + t!.height);
    expect(m!.width).toBeGreaterThanOrEqual(t!.width);
    // The same size as the filter buttons.
    expect(triggerSize).toBe(filterSize);
    await expect(menu.getByRole("option", { name: "Newest" })).toBeVisible();
    await expect(menu.getByRole("option", { name: "Top rated" })).toBeVisible();
  });

  test("Tab reaches search, then the filters, the sort and the tiles", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop only");
    await openBrowse(page);
    await tilesLoaded(page);
    await searchField(page).focus();
    const seen: string[] = [];
    for (let i = 0; i < 8 && !seen.includes("tile"); i++) {
      const stop = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el) return "";
        if (el.closest("ul[aria-label='Search results']")) return "tile";
        return el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
      });
      seen.push(stop);
      if (stop !== "tile") await page.keyboard.press("Tab");
    }
    expect(seen).toEqual(["Search books", "Genre", "Language", "Length", "Sort", "tile"]);
  });

  test.describe("at phone width", () => {
    for (const width of [390, 320]) {
      test(`no sideways scroll at ${width}`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "chromium", "sets its own viewport");
        await page.setViewportSize({ width, height: 800 });
        await openBrowse(page, "?q=a&genre=mystery&length=short");
        await expect(main(page).getByText('Results for "a"')).toBeVisible();
        expect(await scrollWidth(page)).toBeLessThanOrEqual(width);
        await openBrowse(page, "?genre=mystery");
        await tilesLoaded(page);
        expect(await scrollWidth(page)).toBeLessThanOrEqual(width);
      });
    }

    test("with only a query, Clear all lines up with the left edge", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "sets its own viewport");
      await page.setViewportSize({ width: 390, height: 800 });
      await openBrowse(page, "?q=signal");
      const clear = main(page).getByRole("button", { name: "Clear all" });
      await expect(clear).toBeVisible();
      const [c, s] = [await clear.boundingBox(), await searchField(page).boundingBox()];
      expect(c!.x).toBeCloseTo(s!.x, 0);
    });
  });

  test.describe("phone search link", () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== "mobile", "the search link is phone only");
    });
    const link = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Search", exact: true });

    test("from another page it focuses the field and leaves no focus param", async ({ page }) => {
      await page.goto("/");
      await hydrated(link(page));
      await link(page).click();
      await expect(page).toHaveURL(/\/browse$/);
      await expect(searchField(page)).toBeFocused();
      expect(page.url()).not.toContain("focus");
    });

    test("while already on browse it focuses the field again", async ({ page }) => {
      await openBrowse(page);
      await hydrated(link(page));
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await expect(searchField(page)).not.toBeFocused();
      await link(page).click();
      await expect(searchField(page)).toBeFocused();
      await expect(page).toHaveURL(/\/browse$/);
      expect(page.url()).not.toContain("focus");
    });
  });

  test.describe("filters sheet", () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== "mobile", "the sheet is phone only");
    });

    test("a length applies and Show results closes the sheet", async ({ page }) => {
      await openBrowse(page);
      const trigger = main(page).getByRole("button", { name: /^Filters/ });
      await hydrated(trigger);
      await trigger.click();
      const sheet = page.getByRole("dialog", { name: "Filters" });
      await sheet.getByRole("radio", { name: "3 to 10 hours" }).click();
      await sheet.getByRole("button", { name: "Show results" }).click();
      await expect(sheet).toBeHidden();
      await expect(chip(page, "3 to 10 hours")).toBeVisible();
      await expect(main(page).getByRole("button", { name: "Filters (1)" })).toBeVisible();
    });

    test("axe is clean with the sheet open", async ({ page }) => {
      await openBrowse(page);
      const trigger = main(page).getByRole("button", { name: /^Filters/ });
      await hydrated(trigger);
      await trigger.click();
      const sheet = page.getByRole("dialog", { name: "Filters" });
      await expect(sheet.getByRole("radio", { name: /^Mystery/ })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  });

  test("axe is clean with a filter popover open", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "popovers are desktop only");
    await openBrowse(page);
    await filterButton(page, "Genre").click();
    await expect(page.getByRole("radio", { name: /^Mystery/ })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean on the results in ${theme}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "desktop project only");
      await withTheme(page, theme);
      await openBrowse(page, "?q=signal&genre=mystery");
      await tilesLoaded(page);
      await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^((?!dark).)*$/);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

// A routed catalogue of 30 books in two pages, since the local one holds three.
test.describe("infinite scroll", () => {
  const TOTAL = 30;
  const FIRST_PAGE = 24;
  const book = (n: number) => ({
    id: `fixture-${n}`,
    slug: `fixture-book-${n}`,
    title: `Fixture Book ${String(n).padStart(2, "0")}`,
    authorName: "Fixture Author",
    narrator: null,
    coverUrl: null,
    totalDurationSec: 3600,
    ratingAvg: 0,
    ratingCount: 0,
    accessLevel: "FREE",
  });

  /** Serves the two pages. `secondPage` can be switched to fail; the counts say how often each was asked for. */
  async function serveCatalogue(page: Page, baseURL: string) {
    const state = { secondPage: "ok" as "ok" | "fail", first: 0, second: 0 };
    const cors = {
      "access-control-allow-origin": new URL(baseURL).origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type",
    };
    await page.route(/\/api\/books\?/, async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const cursor = url.searchParams.get("cursor");
      if (cursor) {
        state.second++;
        // Slow enough that a second request for it would overlap this one.
        await new Promise((r) => setTimeout(r, 300));
        if (state.secondPage === "fail") {
          return route.fulfill({
            status: 400,
            headers: cors,
            contentType: "application/json",
            body: JSON.stringify({ statusCode: 400, data: null, message: "Boom", success: false }),
          });
        }
      } else state.first++;
      const items = cursor
        ? Array.from({ length: TOTAL - FIRST_PAGE }, (_, i) => book(FIRST_PAGE + i + 1))
        : Array.from({ length: FIRST_PAGE }, (_, i) => book(i + 1));
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: "application/json",
        body: JSON.stringify({
          statusCode: 200,
          data: { items, nextCursor: cursor ? null : "page-2" },
          message: "Request successful",
          success: true,
        }),
      });
    });
    return state;
  }

  const tiles = (page: Page) => results(page).getByRole("listitem");

  test("scrolling loads the second page once, with no duplicates, then ends", async ({ page, baseURL, isMobile }) => {
    // Four desktop rows end about 1400px down, right where an 800px window plus the 600px margin reaches: with
    // that height the second page may load at once. A lower window keeps it out of reach until the scroll.
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 600 });
    const state = await serveCatalogue(page, baseURL!);
    await openBrowse(page);
    await expect(tiles(page)).toHaveCount(FIRST_PAGE);
    expect(state.second).toBe(0);

    await tiles(page).last().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 100_000);
    await expect(tiles(page)).toHaveCount(TOTAL);
    await expect(main(page).getByText("That's everything.")).toBeVisible();
    await settle(page);
    expect(state.second).toBe(1);
    const hrefs = await results(page).getByRole("link").evaluateAll((els) => els.map((a) => a.getAttribute("href")));
    expect(new Set(hrefs).size).toBe(TOTAL);
  });

  test("a failing second page shows its error, does not loop, and Try again works", async ({ page, baseURL }) => {
    const state = await serveCatalogue(page, baseURL!);
    state.secondPage = "fail";
    await openBrowse(page);
    await expect(tiles(page)).toHaveCount(FIRST_PAGE);
    await page.mouse.wheel(0, 100_000);
    await expect(main(page).getByText("We couldn't load more books.")).toBeVisible();
    expect(state.second).toBe(1);

    // Leave the sentinel's reach and come back: it must not ask again by itself.
    await page.mouse.wheel(0, -100_000);
    await settle(page);
    await page.mouse.wheel(0, 100_000);
    await settle(page);
    await settle(page);
    expect(state.second).toBe(1);

    state.secondPage = "ok";
    await main(page).getByRole("button", { name: "Try again" }).click();
    await expect(tiles(page)).toHaveCount(TOTAL);
    await expect(main(page).getByText("That's everything.")).toBeVisible();
    expect(state.second).toBe(2);
  });
});

test.describe("API down", () => {
  test("shows the error with Try again", async ({ page }) => {
    // Inverse of the usual skip: run with NEXT_PUBLIC_API_URL=http://localhost:3999 on the web server and the tests.
    test.skip(await isApiReachable(page), "needs the API unreachable: run with NEXT_PUBLIC_API_URL=http://localhost:3999");
    await openBrowse(page);
    const alert = main(page).getByRole("alert");
    await expect(alert.getByText("We couldn't load results.")).toBeVisible({ timeout: 20_000 });
    await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});
