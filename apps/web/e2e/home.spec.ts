import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "../lib/env";
import { mockChapterAudio } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const BOOK = "harbor-lights";
const BOOK_TITLE = "Harbor Lights";

const main = (page: Page) => page.getByRole("main");
const row = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const bar = (page: Page) => page.getByRole("region", { name: "Audio player" });

/** Waits until the rows have rendered, so the skeleton is gone before anything is measured. */
async function ready(page: Page) {
  await expect(row(page, "New releases").getByRole("heading", { level: 2 })).toBeVisible();
  await expect(page.locator("[data-testid=row-skeleton]")).toHaveCount(0);
}

async function withTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
}

test.describe("signed out", () => {
  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("sees the hero and rows, and the gate on play", async ({ page, isMobile }) => {
    // Tile Play buttons are hidden for coarse pointers (the tile is a link to the book instead).
    await page.goto("/");
    await expect(main(page).getByRole("heading", { level: 1, name: /Great books,\s*read aloud\./ })).toBeVisible();
    const releases = row(page, "New releases");
    await expect(releases).toBeVisible();
    await expect(releases.getByRole("link").first()).toBeVisible();

    test.skip(isMobile, "tile Play buttons are hidden on touch devices");
    await releases.getByRole("button", { name: /^Play / }).first().click();
    const gate = page.getByRole("dialog", { name: "Sign up to start listening" });
    await expect(gate).toBeVisible();
    await gate.getByRole("link", { name: "Sign up free" }).click();
    await expect(page).toHaveURL(/\/sign-up\?returnTo=%2F$/);
  });

  test("the hero's Listen opens the gate", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const listen = main(page).getByRole("button", { name: /^Listen to / });
    await hydrated(listen);
    await listen.click();
    await expect(page.getByRole("dialog", { name: "Sign up to start listening" })).toBeVisible();
  });

  test("a dot changes the hero's book and moves nothing", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const dots = main(page).getByRole("group", { name: "Choose a book" }).getByRole("button");
    const third = (await dots.nth(2).getAttribute("aria-label"))!.replace(/^Show /, "");
    const top = () => row(page, "New releases").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const before = await top();

    await hydrated(dots.nth(2));
    await dots.nth(2).click();
    await expect(main(page).getByRole("button", { name: `Listen to ${third}`, exact: true })).toBeVisible();
    await expect(dots.nth(2)).toHaveAttribute("aria-current", "true");
    // The new cover ends up in the middle of the carousel, and only it can be reached.
    const covers = main(page).getByRole("region", { name: "Featured books" });
    await expect(covers.getByRole("link")).toHaveCount(1);
    await expect
      .poll(async () => {
        const outer = (await covers.boundingBox())!;
        const inner = (await covers.getByRole("link").boundingBox())!;
        return Math.abs(outer.x + outer.width / 2 - (inner.x + inner.width / 2));
      })
      .toBeLessThan(2);
    expect(await top()).toBe(before);
  });

  test("focus on a cover follows a swipe to the new cover", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const cover = main(page).getByRole("region", { name: "Featured books" }).getByRole("link");
    await hydrated(cover);
    const first = await cover.getAttribute("href");
    await cover.focus();
    const box = (await cover.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - box.width * 0.7, y, { steps: 10 });
    await page.mouse.up();
    await expect(cover).not.toHaveAttribute("href", first!);
    await expect(cover).toBeFocused();
  });

  test("the arrow buttons keep the focus, and the arrow keys change nothing", async ({ page, isMobile }) => {
    test.skip(isMobile, "the arrow buttons are for a mouse");
    await page.goto("/");
    await ready(page);
    const next = main(page).getByRole("button", { name: "Next book" });
    const cover = main(page).getByRole("region", { name: "Featured books" }).getByRole("link");
    await hydrated(next);
    const first = await cover.getAttribute("href");
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(cover).not.toHaveAttribute("href", first!);
    await expect(next).toBeFocused();
    const second = await cover.getAttribute("href");
    await page.keyboard.press("ArrowRight");
    await cover.focus();
    await page.keyboard.press("ArrowRight");
    await expect(cover).toHaveAttribute("href", second!);
  });

  for (const [name, title] of [
    ["200-character title", "The long and winding title of a book ".repeat(6).slice(0, 200).trim()],
    ["60-character word", "x".repeat(60)],
  ] as const) {
    test(`a ${name} fits the hero at 320`, async ({ page }) => {
      const home = await (await page.request.get(`${API_URL}/api/home`)).json();
      const first: string = home.data.newReleases[0].title;
      const inHtml = first
        .replaceAll("&", "&amp;")
        .replaceAll("'", "&#x27;")
        .replaceAll('"', "&quot;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      // The server renders the page, so the title is swapped in its HTML. In dev such a page does not hydrate (Chrome
      // blocks the dev socket of a page that did not come from the network), and layout does not need it to.
      await page.route((url) => url.pathname === "/", async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replaceAll(inHtml, title) });
      });
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto("/");
      await ready(page);
      await expect(main(page).getByRole("button", { name: `Listen to ${title}`, exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      // The hero clips what sticks out of it, so the page's width alone would not show a title that is too wide.
      const line = page.getByTestId("hero-details").getByText(title);
      const box = (await line.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    });
  }

  test("Browse books moves focus to the first row heading", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones have no Browse books button: the books are right there");
    await page.goto("/");
    await ready(page);
    await main(page).getByRole("link", { name: "Browse books", exact: true }).click();
    await expect(row(page, "New releases").getByRole("heading", { level: 2 })).toBeFocused();
  });
});

test.describe("listener", () => {
  test.use({ storageState: authFile("listener") });

  test("sees the greeting, not the landing headline", async ({ page }) => {
    await skipUnlessApi(page);
    await page.goto("/");
    await expect(main(page).getByRole("heading", { level: 1, name: "Welcome back, Ada" })).toBeVisible();
    await expect(main(page).getByRole("heading", { level: 1, name: /Great books/ })).toHaveCount(0);
    await expect(main(page).getByRole("link", { name: "Browse books" })).toHaveCount(0);
    await ready(page);
  });

  test("an expired session on play shows the gate", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "tile Play buttons are hidden on touch devices");
    await skipUnlessApi(page);
    // Read while the session is still good, so the page goes on trusting it and the stream is the first to say no.
    const meRead = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/me");
    await page.goto("/");
    await expect(main(page).getByRole("heading", { level: 1, name: "Welcome back, Ada" })).toBeVisible();
    await ready(page);
    await (await meRead).finished();
    // Only this context's copy of the cookies goes; the shared session on the server stays valid.
    await context.clearCookies();
    await row(page, "New releases").getByRole("button", { name: /^Play / }).first().click();
    await expect(page.getByRole("dialog", { name: "Sign up to start listening" })).toBeVisible();
  });
});

// The moderator fixture stands in for a listener below, on a book no other spec plays (harbor-lights; the player
// specs use the-silent-signal), so the saved position is only ever this test's own. Never the admin account:
// it comes from SUPER_ADMIN_* and can be a developer's real one. See the note in helpers/users.ts.
test.describe("continue listening", () => {
  // Both tests save progress for the same user and book: they must not run in parallel.
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: authFile("moderator") });
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop project only: both projects would share one saved position");
  });

  async function bookInfo(page: Page) {
    const res = await (await page.request.get(`${API_URL}/api/books/${BOOK}`)).json();
    const chapters: { id: string }[] = res.data.book.chapters;
    return { bookId: res.data.book.id as string, chapters };
  }
  const put = (page: Page, baseURL: string, bookId: string, chapterId: string, positionSec: number) =>
    page.request.put(`${API_URL}/api/progress/${bookId}`, {
      headers: { Origin: new URL(baseURL).origin },
      data: { chapterId, positionSec },
    });
  const saved = async (page: Page, bookId: string) =>
    (await (await page.request.get(`${API_URL}/api/progress/${bookId}`)).json()).data?.progress as
      | { chapterId: string; positionSec: number }
      | undefined;

  test("a book played past a save shows in Continue listening", async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await skipUnlessApi(page);
    const { bookId, chapters } = await bookInfo(page);
    // Start from a known place, so only this run can put the position past 30.
    expect((await put(page, baseURL!, bookId, chapters[0]!.id, 0)).ok()).toBe(true);

    await mockChapterAudio(page);
    // The fixture page only plays the-silent-signal, which other specs save progress for as this user:
    // play from the home tile instead, which is the flow under test anyway.
    await page.goto("/");
    await row(page, "New releases").getByRole("button", { name: `Play ${BOOK_TITLE}` }).click();
    await expect(bar(page).getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 10_000 });
    // A forward skip and a pause save at once (SaveReason "seek"/"pause"), so the test need not wait for the 15 s interval.
    await bar(page).getByRole("button", { name: "Forward 30 seconds" }).click();
    await bar(page).getByRole("button", { name: "Pause", exact: true }).click();
    await expect.poll(async () => (await saved(page, bookId))?.positionSec ?? 0, { timeout: 15_000 }).toBeGreaterThanOrEqual(30);

    await page.goto("/");
    const continuing = row(page, "Continue listening");
    await expect(continuing).toBeVisible();
    await expect(continuing.getByRole("button", { name: `Resume ${BOOK_TITLE}` })).toBeVisible();
  });

  test("Resume starts at the saved chapter and position", async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await skipUnlessApi(page);
    const { bookId, chapters } = await bookInfo(page);
    expect((await put(page, baseURL!, bookId, chapters[1]!.id, 20)).ok()).toBe(true);

    await mockChapterAudio(page);
    await page.goto("/");
    await row(page, "Continue listening").getByRole("button", { name: `Resume ${BOOK_TITLE}` }).click();
    await expect(bar(page).getByText(/^Ch\. 2 ·/)).toBeVisible({ timeout: 10_000 });
    await expect
      .poll(() => page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(20);
  });
});

test.describe("API down at render", () => {
  test("the page still answers with the hero and an error with Try again", async ({ page }) => {
    // Inverse of the usual skip: run with NEXT_PUBLIC_API_URL=http://localhost:3999 on the web server and the tests.
    test.skip(await isApiReachable(page), "needs the API unreachable: run with NEXT_PUBLIC_API_URL=http://localhost:3999");
    const response = await page.goto("/");
    expect(response!.status()).toBe(200);
    await expect(main(page).getByRole("heading", { level: 1, name: /Great books,\s*read aloud\./ })).toBeVisible();
    const alert = main(page).getByRole("alert");
    await expect(alert.getByText("We couldn't load books.")).toBeVisible({ timeout: 20_000 });
    await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

const VARIANTS = [
  { name: "signed out", storage: undefined },
  { name: "listener", storage: authFile("listener") },
] as const;

for (const variant of VARIANTS) {
  test.describe(`${variant.name} layout`, () => {
    if (variant.storage) test.use({ storageState: variant.storage });
    test.beforeEach(async ({ page }) => {
      await skipUnlessApi(page);
    });

    for (const theme of ["light", "dark"] as const) {
      test(`axe is clean in ${theme}`, async ({ page }) => {
        await withTheme(page, theme);
        await page.goto("/");
        await ready(page);
        await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^((?!dark).)*$/);
        expect(await axeViolations(page)).toEqual([]);
      });
    }

    for (const width of [390, 320]) {
      test(`no horizontal scroll at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/");
        await ready(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        // The rows scroll inside themselves.
        const list = row(page, "New releases").getByRole("list");
        expect(await list.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
      });
    }
  });
}
