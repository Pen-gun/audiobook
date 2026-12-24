import { expect, test, type Page } from "@playwright/test";
import { mockChapterAudio } from "./helpers/audio";
import { authFile, EMPTY_STORAGE_STATE, signInAs, submitSignIn } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { bookBySlug, getProgress, putProgress, setSaved } from "./helpers/fixture-api";
import { hydrated } from "./helpers/hydration";
import { E2E_USERS } from "./helpers/users";

// The listener's books here are harbor-lights only (see the map in helpers/users.ts); book.spec.ts owns
// roots-and-circuits, so this spec never asserts that a shelf is empty or has an exact size.
const SLUG = "harbor-lights";
const TITLE = "Harbor Lights";

const main = (page: Page) => page.getByRole("main");
const tab = (page: Page, name: string) => main(page).getByRole("tab", { name });
const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);
const tile = (page: Page, shelf: string) => main(page).getByRole("list", { name: shelf }).getByRole("link", { name: new RegExp(TITLE) });

async function openLibrary(page: Page, query = "", theme?: "light" | "dark") {
  if (theme) await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  await page.goto(`/library${query}`);
  await expect(main(page).getByRole("heading", { level: 1, name: "Your library" })).toBeVisible();
  await hydrated(tab(page, "Saved"));
}

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the listener's data is shared, tests set their own viewports");
});

test.describe("signed out", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });
  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("/library goes to sign in and back", async ({ page }) => {
    await page.goto("/library");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Flibrary$/);
  });

  test("returnTo keeps the tab through sign in", async ({ page }) => {
    test.setTimeout(90_000); // the form may meet the sign-in rate limit
    await page.goto("/library?tab=finished");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Flibrary%3Ftab%3Dfinished$/);
    await hydrated(page.getByRole("button", { name: "Sign in" }));
    await submitSignIn(page, E2E_USERS.listener);
    await expect(page).toHaveURL(/\/library\?tab=finished$/);
    await expect(tab(page, "Finished")).toHaveAttribute("aria-selected", "true");
  });
});

// Sessions of their own, never the shared listener state: these end them.
test.describe("session end", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });
  test.beforeEach(async ({ page, baseURL }) => {
    test.setTimeout(90_000); // signInAs may wait out the sign-in rate limit
    await skipUnlessApi(page);
    await signInAs(page, E2E_USERS.listener, baseURL!);
  });

  test("a deliberate sign-out ends on the home page, never on sign-in", async ({ page }) => {
    const visited: string[] = [];
    page.on("framenavigated", (frame) => visited.push(frame.url()));
    await openLibrary(page, "?tab=finished");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(page).toHaveURL(/^[^?#]*\/$/);
    expect(visited.filter((url) => url.includes("/sign-in"))).toEqual([]);
  });

  test("an expired session goes to sign-in and keeps the tab", async ({ page, context }) => {
    await openLibrary(page);
    // The page's own first requests must be over, or one of them would already meet the missing session.
    await page.waitForLoadState("networkidle");
    await context.clearCookies();
    await tab(page, "Finished").click();
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Flibrary%3Ftab%3Dfinished$/);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(tab(page, "Finished")).toHaveCount(0);
  });
});

test.describe("listener", () => {
  test.use({ storageState: authFile("listener") });
  test.describe.configure({ mode: "serial" });

  let bookId = "";
  let chapters: Awaited<ReturnType<typeof bookBySlug>>["chapters"] = [];

  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ storageState: authFile("listener") });
    try {
      const book = await bookBySlug(request, SLUG);
      bookId = book.id;
      chapters = book.chapters;
      await setSaved(request, baseURL!, bookId, false);
      await putProgress(request, baseURL!, bookId, chapters[0]!.id, 0);
    } catch (error) {
      if (!String(error).includes("ECONNREFUSED")) throw error;
    } finally {
      await request.dispose();
    }
  });

  test.afterAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ storageState: authFile("listener") });
    try {
      if (!bookId) return;
      await setSaved(request, baseURL!, bookId, false);
      // The API cannot delete progress: put it back at the start so the book is not left Finished.
      await putProgress(request, baseURL!, bookId, chapters[0]!.id, 0);
    } finally {
      await request.dispose();
    }
  });

  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("a book saved on its page is under Saved; Remove, then Undo", async ({ page }) => {
    await page.goto(`/books/${SLUG}`);
    await hydrated(main(page).getByRole("heading", { level: 1 }));
    await main(page).getByRole("button", { name: "Add to library" }).click();
    await expect(main(page).getByRole("button", { name: "In your library" })).toBeVisible();

    await openLibrary(page);
    await expect(tab(page, "Saved")).toHaveAttribute("aria-selected", "true");
    await expect(tile(page, "Saved")).toBeVisible();

    await main(page).getByRole("button", { name: `Remove ${TITLE} from library` }).click();
    await expect(tile(page, "Saved")).toBeHidden();
    const toast = page.locator("[data-sonner-toast]", { hasText: "Removed from your library." });
    await expect(toast).toBeVisible();

    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(tile(page, "Saved")).toBeVisible();
    // The undo reached the API, not only the cache.
    await page.reload();
    await hydrated(tab(page, "Saved"));
    await expect(tile(page, "Saved")).toBeVisible();
  });

  test("arrow keys move between tabs and the URL follows", async ({ page }) => {
    await openLibrary(page);
    await tab(page, "Saved").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "In progress")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tab(page, "In progress")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/library\?tab=in_progress$/);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(tab(page, "Finished")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/library\?tab=finished$/);
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/library$/);
    await expect(tab(page, "Saved")).toHaveAttribute("aria-selected", "true");
  });

  test("an unknown tab falls back to Saved", async ({ page }) => {
    await openLibrary(page, "?tab=wishlist");
    await expect(tab(page, "Saved")).toHaveAttribute("aria-selected", "true");
  });

  test("after 16 s of playing, In progress lists the book", async ({ page, request }) => {
    test.setTimeout(75_000);
    await mockChapterAudio(page);
    await page.goto(`/books/${SLUG}`);
    await hydrated(main(page).getByRole("heading", { level: 1 }));
    await main(page).getByRole("button", { name: /^(Start listening|Resume)/ }).click();
    const player = page.getByRole("region", { name: "Audio player" });
    await expect(player.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 15_000 });
    // The 15 s interval save is what puts it on the shelf while it is still playing.
    await expect.poll(async () => (await getProgress(request, bookId))?.positionSec ?? 0, { timeout: 30_000 }).toBeGreaterThan(0);
    await player.getByRole("button", { name: "Pause", exact: true }).click();

    await page.goto("/library?tab=in_progress");
    await hydrated(tab(page, "Saved"));
    await expect(main(page).getByRole("button", { name: `Resume ${TITLE}` })).toBeVisible();
  });

  test("a finished book is under Finished and Listen again restarts it", async ({ page, request, baseURL }) => {
    const last = chapters.at(-1)!;
    await putProgress(request, baseURL!, bookId, last.id, last.durationSec);
    await mockChapterAudio(page);
    await openLibrary(page, "?tab=finished");
    const again = main(page).getByRole("button", { name: `Listen again ${TITLE}` });
    await expect(again).toBeVisible();
    await again.click();
    await expect(page.getByRole("region", { name: "Audio player" }).getByText(/Ch\. 1 · /)).toBeVisible({ timeout: 15_000 });
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme} with a saved book`, async ({ page, request, baseURL }) => {
      await setSaved(request, baseURL!, bookId, true);
      await openLibrary(page, "", theme);
      await expect(tile(page, "Saved")).toBeVisible();
      await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
      expect(await axeViolations(page)).toEqual([]);
      await tab(page, "Finished").click();
      await expect(main(page).getByRole("tabpanel")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("no sideways scroll at 700, 390 and 320 px", async ({ page, request, baseURL }) => {
    await setSaved(request, baseURL!, bookId, true);
    await openLibrary(page);
    await expect(tile(page, "Saved")).toBeVisible();
    for (const width of [700, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await scrollWidth(page), `${width}px`).toBeLessThanOrEqual(width);
    }
  });
});
