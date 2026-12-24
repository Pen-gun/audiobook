import type { ImportJob, LibrivoxSearchResult } from "../lib/api-types";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, main, openAdmin, toast } from "./helpers/admin";
import { authFile } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";

// No request of these tests reaches the API's import routes: a real search goes to LibriVox, and a real import
// writes a book into the owner's database. Every call under /api/admin/imports is answered here.

const result = (over: Partial<LibrivoxSearchResult> = {}): LibrivoxSearchResult => ({
  externalId: "101",
  title: "e2e The Three Musketeers",
  authors: "Alexandre Dumas",
  language: "English",
  totalTimeSecs: 82_800,
  sectionCount: 67,
  alreadyImported: false,
  ...over,
});
const job = (over: Partial<ImportJob> = {}): ImportJob => ({
  id: "job-1",
  source: "LIBRIVOX",
  externalId: "101",
  title: null,
  status: "QUEUED",
  copyToStorage: false,
  error: null,
  bookId: null,
  createdById: "admin",
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
  ...over,
});

type Answer = { status?: number; data?: unknown; code?: string; message?: string };
/** Answers the import routes from `state`, which a test may change as it goes. Returns what was posted. */
async function mockImports(page: Page) {
  const state = {
    search: (_q: string): Answer => ({ data: { results: [] } }),
    start: (): Answer => ({ status: 201, data: { job: job() } }),
    jobs: [] as ImportJob[],
    posted: [] as unknown[],
    searched: [] as string[],
  };
  await page.route(/\/api\/admin\/imports(\/|\?|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    let answer: Answer;
    if (url.pathname.endsWith("/search")) {
      const q = url.searchParams.get("q") ?? "";
      state.searched.push(q);
      answer = state.search(q);
    } else if (request.method() === "POST") {
      state.posted.push(request.postDataJSON());
      answer = state.start();
    } else answer = { data: { items: state.jobs, nextCursor: null } };
    const { status = 200, data = null, code, message = "OK" } = answer;
    const success = status < 400;
    await route.fulfill({
      status,
      contentType: "application/json",
      // The envelope of apps/api/src/lib/apiHelper/api-response.ts.
      body: JSON.stringify(
        success
          ? { statusCode: status, data, message, success }
          : { statusCode: status, data: null, success, message, errors: [], code },
      ),
    });
  });
  return state;
}

const search = (page: Page) => main(page).getByRole("searchbox", { name: "Search LibriVox" });
const results = (page: Page) => main(page).getByRole("table", { name: "Search results" });
const recent = (page: Page) => main(page).getByRole("table", { name: "Recent imports" });
const open = (page: Page, query = "", theme?: "light" | "dark") =>
  openAdmin(page, `/admin/imports${query}`, "Import from LibriVox", theme);

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: tests set their own viewports");
  await skipUnlessApi(page);
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });
  test("gets a 404", async ({ page }) => {
    const res = await page.goto("/admin/imports");
    expect(res?.status()).toBe(404);
  });
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("LibriVox down: says so, and Try again searches again", async ({ page }) => {
    const state = await mockImports(page);
    state.search = () => ({ status: 502, code: "LIBRIVOX_UNAVAILABLE", message: "LibriVox is unavailable" });
    await open(page);
    await expect(main(page).getByText("No imports yet.")).toBeVisible();
    await expect(main(page).getByText("Search for a title or author to see what's available.")).toBeVisible();
    await search(page).fill("   ");
    await search(page).press("Enter");
    expect(state.searched).toEqual([]);

    await search(page).fill("  dumas ");
    await search(page).press("Enter");
    await expect(main(page).getByText("LibriVox isn't responding. Try again in a minute.")).toBeVisible();
    await expect(page).toHaveURL(/\?q=dumas$/);
    expect(state.searched).toEqual(["dumas"]);

    state.search = () => ({ data: { results: [result()] } });
    await main(page).getByRole("button", { name: "Try again" }).click();
    await expect(results(page)).toContainText("Alexandre Dumas");
    await expect(results(page)).toContainText("23 h");

    state.search = () => ({ data: { results: [] } });
    await search(page).fill("nothing");
    await main(page).getByRole("button", { name: "Search", exact: true }).click();
    await expect(main(page).getByText('Nothing on LibriVox matches "nothing".').last()).toBeVisible();
  });

  test("an import goes from Import to Queued, Running and Done, with a toast that opens the book", async ({ page }) => {
    test.setTimeout(60_000);
    const state = await mockImports(page);
    state.search = () => ({
      data: { results: [result(), result({ externalId: "102", title: "e2e Twenty Years After", alreadyImported: true })] },
    });
    await open(page, "?q=dumas");
    await expect(results(page).getByRole("button", { name: "Imported: e2e Twenty Years After" })).toBeVisible();
    await main(page).getByRole("checkbox", { name: "Copy audio to our storage" }).click();

    state.start = () => {
      state.jobs = [job()];
      return { status: 201, data: { job: job() } };
    };
    await results(page).getByRole("button", { name: "Import e2e The Three Musketeers" }).click();
    await expect(toast(page, "Import started.")).toBeVisible();
    expect(state.posted).toEqual([{ externalId: "101", copyToStorage: true }]);
    const queued = results(page).getByRole("button", { name: "Queued: e2e The Three Musketeers" });
    await expect(queued).toBeVisible();
    await expect(queued).toBeFocused();
    await expect(recent(page).getByRole("row", { name: /Three Musketeers/ })).toContainText("Queued");

    state.jobs = [job({ status: "RUNNING", title: "e2e The Three Musketeers" })];
    await expect(recent(page)).toContainText("Running", { timeout: 10_000 });
    state.jobs = [job({ status: "DONE", title: "e2e The Three Musketeers", bookId: "book-1" })];
    const done = toast(page, "Import finished. The book is ready as a draft.");
    await expect(done).toBeVisible({ timeout: 10_000 });
    await expect(results(page).getByRole("button", { name: "Imported: e2e The Three Musketeers" })).toBeVisible();
    await expect(recent(page).getByRole("link", { name: /^Open book/ })).toHaveAttribute("href", "/admin/books/book-1");
    await done.getByRole("button", { name: "Open" }).click();
    await expect(page).toHaveURL(/\/admin\/books\/book-1$/);
  });

  test("already imported elsewhere, and a failed job with its error", async ({ page }) => {
    const state = await mockImports(page);
    state.search = () => ({ data: { results: [result()] } });
    state.start = () => ({ status: 409, code: "ALREADY_IMPORTED", message: "Already imported" });
    const error = "LibriVox answered 500 for section 12. ".repeat(12);
    state.jobs = [job({ id: "job-2", externalId: "300", status: "FAILED", title: "e2e Broken", error })];
    await open(page, "?q=dumas");
    await results(page).getByRole("button", { name: "Import e2e The Three Musketeers" }).click();
    await expect(toast(page, "This book is already imported or being imported.")).toBeVisible();
    await expect(results(page).getByRole("button", { name: "Imported: e2e The Three Musketeers" })).toBeVisible();

    const row = recent(page).getByRole("row", { name: /e2e Broken/ });
    await expect(row).toContainText("Failed");
    const text = row.getByText(/^LibriVox answered 500/);
    const short = (await text.boundingBox())!.height;
    await row.getByRole("button", { name: "Show error" }).click();
    await expect(row.getByRole("button", { name: "Hide error" })).toHaveAttribute("aria-expanded", "true");
    expect((await text.boundingBox())!.height).toBeGreaterThan(short);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme} with results and jobs, and nothing scrolls sideways`, async ({ page }) => {
      const state = await mockImports(page);
      state.search = () => ({
        data: {
          results: [
            result(),
            result({ externalId: "102", title: "e2e " + "Longwordwithoutspaces".repeat(5), alreadyImported: true }),
          ],
        },
      });
      state.jobs = [
        job({ id: "j1", externalId: "106", status: "RUNNING", title: "e2e Running" }),
        job({ id: "j2", externalId: "103", status: "DONE", title: "e2e Done", bookId: "book-1" }),
        job({ id: "j3", externalId: "104", status: "FAILED", title: "e2e Failed", error: "x".repeat(300) }),
        job({ id: "j4", externalId: "105" }),
      ];
      await open(page, "?q=dumas", theme);
      await expect(results(page).getByRole("button", { name: /^Import e2e/ })).toBeVisible();
      await expect(recent(page)).toContainText("Running");
      expect(await axeViolations(page)).toEqual([]);
      await expectNoSidewaysScroll(page, [1280, 1024, 768, 700, 390, 320]);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
