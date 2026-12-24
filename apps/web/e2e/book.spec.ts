import { expect, test, type Page } from "@playwright/test";
import { mockChapterAudio } from "./helpers/audio";
import { authFile, EMPTY_STORAGE_STATE } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { bookBySlug, deleteAllBookmarks, deleteOwnReview, getProgress, putProgress, setSaved } from "./helpers/fixture-api";
import { hydrated } from "./helpers/hydration";

// Which book this spec writes to (see the map in helpers/users.ts): signed-out and layout checks only read
// the-silent-signal; everything the listener changes happens on roots-and-circuits.
const READ_ONLY = "the-silent-signal";
const OWNED = "roots-and-circuits";

const main = (page: Page) => page.getByRole("main");
const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/**
 * Radix only checks a radio on arrow focus while the key is still down, and moves focus a task after keydown.
 * A person's key press lasts tens of milliseconds; Playwright's default press has no gap, so give it one.
 */
const arrow = (page: Page, key: "ArrowRight" | "ArrowLeft") => page.keyboard.press(key, { delay: 60 });

async function openBook(page: Page, slug: string, theme?: "light" | "dark") {
  if (theme) await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  await page.goto(`/books/${slug}`);
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
  await hydrated(main(page).getByRole("heading", { level: 1 }));
}

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the listener's data is shared, tests set their own viewports");
});

test.describe("signed out", () => {
  test.use({ storageState: EMPTY_STORAGE_STATE });
  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("shows the book and opens the gates", async ({ page }) => {
    await openBook(page, READ_ONLY);
    await expect(main(page).getByRole("heading", { level: 1, name: "The Silent Signal" })).toBeVisible();
    await expect(main(page).getByRole("heading", { name: "Chapters" })).toBeVisible();
    await expect(main(page).getByRole("button", { name: /^Play chapter 1:/ })).toBeVisible();
    await expect(main(page).getByText("No reviews yet")).toBeVisible();

    const gate = page.getByRole("dialog");
    await main(page).getByRole("button", { name: "Start listening" }).click();
    await expect(gate.getByRole("heading", { name: "Sign up to start listening" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gate).toBeHidden();

    await main(page).getByRole("button", { name: "Add to library" }).click();
    await expect(gate.getByRole("heading", { name: "Sign up to keep a library" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gate).toBeHidden();

    await main(page).getByRole("button", { name: "Rate this book" }).click();
    await expect(gate.getByRole("heading", { name: "Sign up to rate this book" })).toBeVisible();
  });

  test("an unknown book is a 404", async ({ page }) => {
    const res = await page.goto("/books/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /not found/i }).first()).toBeVisible();
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}`, async ({ page }) => {
      await openBook(page, READ_ONLY, theme);
      await expect(main(page).getByText("No reviews yet")).toBeVisible();
      await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  for (const width of [700, 390, 320]) {
    test(`no sideways scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await openBook(page, READ_ONLY);
      await expect(main(page).getByText("No reviews yet")).toBeVisible();
      expect(await scrollWidth(page)).toBeLessThanOrEqual(width);
    });
  }
});

test.describe("listener", () => {
  test.use({ storageState: authFile("listener") });
  test.describe.configure({ mode: "serial" });

  let bookId = "";
  let chapters: Awaited<ReturnType<typeof bookBySlug>>["chapters"] = [];

  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ storageState: authFile("listener") });
    try {
      const book = await bookBySlug(request, OWNED);
      bookId = book.id;
      chapters = book.chapters;
      // A clean start: nothing saved, reviewed or bookmarked; progress back at the start (the API cannot delete it).
      await setSaved(request, baseURL!, bookId, false);
      await deleteOwnReview(request, baseURL!, bookId);
      await deleteAllBookmarks(request, baseURL!, bookId);
      await putProgress(request, baseURL!, bookId, chapters[0]!.id, 0);
    } catch (error) {
      // The API being down is skipped per test; anything else must fail loudly.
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
      await deleteOwnReview(request, baseURL!, bookId);
      await deleteAllBookmarks(request, baseURL!, bookId);
      await putProgress(request, baseURL!, bookId, chapters[0]!.id, 0);
    } finally {
      await request.dispose();
    }
  });

  test.beforeEach(async ({ page }) => {
    await skipUnlessApi(page);
  });

  test("plays chapter 2 from the list, then resumes after a reload", async ({ page, request }) => {
    await mockChapterAudio(page);
    await openBook(page, OWNED);
    // beforeAll leaves a saved position at 0:00: "Start listening" is only what shows while that loads.
    await expect(main(page).getByRole("button", { name: "Resume · Ch. 1, 0:00" })).toBeVisible();
    await main(page).getByRole("button", { name: /^Play chapter 2:/ }).click();
    const player = page.getByRole("region", { name: "Audio player" });
    await expect(player.getByText(/Ch\. 2 · /)).toBeVisible({ timeout: 15_000 });
    await expect(main(page).getByRole("button", { name: "Pause" })).toBeVisible();

    // The position is saved on pause (not only on the 15 s tick), once playback has moved past 0:00.
    await expect(player.getByText(/^0:0[1-9]$/).first()).toBeVisible({ timeout: 15_000 });
    await player.getByRole("button", { name: "Pause", exact: true }).click();
    await expect.poll(async () => (await getProgress(request, bookId))?.chapterId).toBe(chapters[1]!.id);
    await page.reload();
    await hydrated(main(page).getByRole("heading", { level: 1 }));
    await expect(main(page).getByRole("button", { name: /^Resume · Ch\. 2, \d+:\d\d$/ })).toBeVisible();
  });

  test("bookmark added in the player appears in the list", async ({ page }) => {
    await mockChapterAudio(page);
    await openBook(page, OWNED);
    await expect(main(page).getByText(/No bookmarks yet/)).toBeVisible();
    await main(page).getByRole("button", { name: /^(Resume|Start listening)/ }).click();
    const player = page.getByRole("region", { name: "Audio player" });
    await expect(player.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 15_000 });

    await player.getByRole("button", { name: "Add bookmark" }).click();
    await expect(page.getByText(/^Bookmark added at /)).toBeVisible();
    await page.getByLabel("Note (optional)").fill("e2e note");
    await page.getByRole("button", { name: "Save note" }).click();

    const section = main(page).getByRole("region", { name: "Your bookmarks" });
    await expect(section.getByRole("button", { name: /^Play bookmark: Ch\. \d/ })).toBeVisible();
    await expect(section.getByText("e2e note")).toBeVisible();
  });

  test("library toggle round trip", async ({ page }) => {
    await openBook(page, OWNED);
    const toggle = main(page).getByRole("button", { name: /^(Add to library|In your library)$/ });
    await expect(toggle).toHaveAccessibleName("Add to library");
    await toggle.click();
    await expect(main(page).getByRole("button", { name: "In your library" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await hydrated(main(page).getByRole("heading", { level: 1 }));
    await expect(main(page).getByRole("button", { name: "In your library" })).toBeVisible();
    await main(page).getByRole("button", { name: "In your library" }).click();
    await expect(main(page).getByRole("button", { name: "Add to library" })).toHaveAttribute("aria-pressed", "false");
  });

  test("star rating works with the arrow keys", async ({ page }) => {
    await openBook(page, OWNED);
    const form = main(page).getByRole("form", { name: "Your review" });
    const stars = form.getByRole("radiogroup", { name: "Your rating" });
    await hydrated(stars);
    // Posting without a rating asks for one. The button is aria-disabled, not disabled, so it can be pressed.
    await form.getByRole("button", { name: "Post review" }).click({ force: true });
    await expect(form.getByText("Choose a rating.")).toBeVisible();

    await stars.getByRole("radio", { name: "1 star" }).focus();
    await arrow(page, "ArrowRight");
    await expect(stars.getByRole("radio", { name: "2 stars" })).toBeChecked();
    await arrow(page, "ArrowRight");
    await arrow(page, "ArrowRight");
    await expect(stars.getByRole("radio", { name: "4 stars" })).toBeChecked();
    await arrow(page, "ArrowLeft");
    await expect(stars.getByRole("radio", { name: "3 stars" })).toBeChecked();
    await expect(form.getByText("Choose a rating.")).toBeHidden();
  });

  test("posts a 5 star review, which the moderator then removes", async ({ page, browser }) => {
    await openBook(page, OWNED);
    const form = main(page).getByRole("form", { name: "Your review" });
    await hydrated(form.getByRole("radiogroup", { name: "Your rating" }));
    await form.getByRole("radio", { name: "5 stars" }).click();
    await form.getByLabel("Review (optional)").fill("Lovely, from the e2e run.");
    await form.getByRole("button", { name: "Post review" }).click();

    const mine = main(page).getByRole("article", { name: "Your review" });
    await expect(mine).toContainText("Lovely, from the e2e run.");
    await expect(mine.getByRole("img", { name: "5 out of 5 stars" })).toBeVisible();
    await expect(main(page).getByText(/Rated 5(\.0)? out of 5 from 1 rating/)).toBeAttached();

    const modContext = await browser.newContext({ storageState: authFile("moderator") });
    try {
      const modPage = await modContext.newPage();
      await openBook(modPage, OWNED);
      const review = main(modPage).getByRole("article", { name: "Review by Ada Listener" });
      await expect(review).toContainText("Lovely, from the e2e run.");
      await review.getByRole("button", { name: "Review options for Ada Listener" }).click();
      await modPage.getByRole("menuitem", { name: "Remove review" }).click();
      await modPage.getByRole("dialog").getByRole("button", { name: "Remove review" }).click();
      await expect(review).toBeHidden();
      await expect(main(modPage).getByText("No reviews yet")).toBeVisible();
    } finally {
      await modContext.close();
    }

    await page.reload();
    await hydrated(main(page).getByRole("heading", { level: 1 }));
    await expect(main(page).getByRole("form", { name: "Your review" })).toBeVisible();
  });

  test("a finished book offers Listen again", async ({ page, baseURL, request }) => {
    const last = chapters.at(-1)!;
    await putProgress(request, baseURL!, bookId, last.id, last.durationSec);
    await mockChapterAudio(page);
    await openBook(page, OWNED);
    const again = main(page).getByRole("button", { name: "Listen again" });
    await expect(again).toBeVisible();
    await again.click();
    const player = page.getByRole("region", { name: "Audio player" });
    await expect(player.getByText(/Ch\. 1 · /)).toBeVisible({ timeout: 15_000 });
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}, with a review form and bookmarks`, async ({ page }) => {
      await openBook(page, OWNED, theme);
      await expect(main(page).getByRole("form", { name: "Your review" })).toBeVisible();
      await expect(main(page).getByRole("region", { name: "Your bookmarks" })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("no sideways scroll at 700, 390 and 320 px", async ({ page }) => {
    await openBook(page, OWNED);
    await expect(main(page).getByRole("form", { name: "Your review" })).toBeVisible();
    for (const width of [700, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await scrollWidth(page), `${width}px`).toBeLessThanOrEqual(width);
    }
  });
});
