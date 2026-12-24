import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  addChapter,
  adminApi,
  booksNamed,
  createBook,
  expectInside,
  expectNoSidewaysScroll,
  getBook,
  main,
  openAdmin,
  removeBooks,
  setBookStatus,
  settled,
  toast,
} from "./helpers/admin";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const PREFIX = "e2e editor ";
const COVER = path.join(__dirname, "fixtures", "cover.png");

const card = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });

const openBook = (page: Page, id: string, title: string, theme?: "light" | "dark") =>
  openAdmin(page, `/admin/books/${id}`, title, theme);

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "one project: the records are shared, tests set their own viewports");
  await skipUnlessApi(page);
});

let api: APIRequestContext;
test.beforeAll(async ({ playwright, baseURL }) => {
  api = await adminApi(playwright, baseURL!);
  if (await isApiReachable(api)) await removeBooks(api, PREFIX);
});
test.afterAll(async () => {
  if (await isApiReachable(api)) await removeBooks(api, PREFIX);
  await api.dispose();
});

test.describe("super admin", () => {
  test.use({ storageState: authFile("admin") });

  test("create, cover upload, publish, unpublish, archive, delete", async ({ page }) => {
    test.setTimeout(90_000);
    const title = `${PREFIX}whole life ${Date.now()}`;

    await openAdmin(page, "/admin/books/new", "New book");
    await button(page, "Create book").click();
    await expect(main(page).getByLabel("Title")).toBeFocused();
    await expect(main(page).getByLabel("Title")).toHaveAttribute("aria-invalid", "true");
    await main(page).getByLabel("Title").fill(title);
    await main(page).getByLabel("Author").fill("E2E Author");
    await button(page, "Create book").click();
    await expect(toast(page, "Book created. Add chapters next.")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/books\/(?!new)[^/?]+$/);
    await expect(main(page).getByRole("heading", { level: 1, name: title })).toBeVisible();
    const id = page.url().split("/").at(-1)!;

    // No chapters yet: Publish is offered, with the reason why not.
    await expect(button(page, "Publish")).toBeDisabled();
    await expect(card(page, "Status").getByText("Add at least one chapter to publish.")).toBeVisible();

    // A real PUT from the browser to the storage: this is what needs CORS there.
    const put = page.waitForResponse((r) => r.request().method() === "PUT" && !r.url().includes("/api/"));
    const picker = page.waitForEvent("filechooser");
    await button(page, "Upload cover").click();
    await (await picker).setFiles(COVER);
    expect((await put).status()).toBe(200);
    await expect(toast(page, "Cover updated.")).toBeVisible();
    const cover = card(page, "Cover").getByRole("img", { name: `Cover of ${title}` });
    await expect(cover).toBeVisible();
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect((await getBook(api, id)).coverUrl).toBeTruthy();

    await addChapter(api, id, "Only chapter");
    await page.reload();
    await hydrated(button(page, "Publish"));
    await button(page, "Publish").click();
    await expect(toast(page, "Book published.")).toBeVisible();
    await expect(button(page, "Unpublish")).toBeVisible();
    await expect(main(page).getByRole("link", { name: "View on site" })).toBeVisible();

    await page.goto(`/browse?q=${encodeURIComponent(title)}`);
    await expect(main(page).getByRole("link", { name: new RegExp(title) })).toBeVisible();

    await openBook(page, id, title);
    await button(page, "Unpublish").click();
    await expect(toast(page, "Book unpublished.")).toBeVisible();
    await expect(button(page, "Publish")).toBeEnabled();
    await expect(main(page).getByRole("link", { name: "View on site" })).toHaveCount(0);

    await button(page, "Archive book").click();
    await page.getByRole("dialog", { name: "Archive this book?" }).getByRole("button", { name: "Archive book" }).click();
    await expect(toast(page, "Book archived.")).toBeVisible();
    await expect(card(page, "Danger zone").getByRole("heading")).toBeFocused();
    await expect(button(page, "Restore to draft")).toBeVisible();

    await button(page, "Delete permanently").click();
    const dialog = page.getByRole("dialog", { name: /permanently\?$/ });
    const confirm = dialog.getByRole("button", { name: "Delete permanently" });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill(title.slice(0, -1));
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill(title);
    await confirm.click();
    await expect(page).toHaveURL(/\/admin\/books$/);
    await expect(toast(page, "Book deleted.")).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Harbor Lights" })).toBeVisible();
    await expect(main(page).getByRole("link", { name: title })).toHaveCount(0);
    expect(await booksNamed(api, title)).toEqual([]);
  });

  test("edits details with genres, and saves only on demand", async ({ page }) => {
    const title = `${PREFIX}details`;
    const { id } = await createBook(api, title);
    await openBook(page, id, title);
    const save = button(page, "Save changes");
    await expect(save).toBeDisabled();

    await main(page).getByLabel("Narrator (optional)").fill("Nora Reader");
    await main(page).getByRole("combobox", { name: "Language" }).click();
    await page.getByRole("option", { name: "French" }).click();
    await button(page, "Add genres").click();
    const genre = page.getByRole("dialog", { name: "Genres" }).getByRole("checkbox").first();
    await genre.click();
    await expect(genre).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(button(page, "Add genres")).toBeFocused();
    await save.click();
    await expect(toast(page, "Changes saved.")).toBeVisible();
    await expect(save).toBeDisabled();

    await page.reload();
    await expect(main(page).getByLabel("Narrator (optional)")).toHaveValue("Nora Reader");
    await expect(main(page).getByRole("combobox", { name: "Language" })).toHaveText("French");
    await expect(main(page).getByRole("group", { name: "Genres" }).getByRole("button", { name: /^Remove / })).toHaveCount(1);
  });

  test("unsaved changes: a link asks first, Stay keeps them, Leave drops them", async ({ page }) => {
    const title = `${PREFIX}unsaved`;
    const { id } = await createBook(api, title);
    await openBook(page, id, title);
    await main(page).getByLabel("Author").fill("Somebody Else");
    const books = main(page).getByRole("link", { name: "Books" });
    await books.click();
    const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(dialog).toBeHidden();
    await expect(books).toBeFocused();
    await expect(main(page).getByLabel("Author")).toHaveValue("Somebody Else");

    await books.click();
    await dialog.getByRole("button", { name: "Leave" }).click();
    await expect(page).toHaveURL(/\/admin\/books$/);
    await expect(dialog).toHaveCount(0);
    expect((await getBook(api, id)).title).toBe(title);
  });

  test("unsaved changes: Back asks first too", async ({ page }) => {
    const title = `${PREFIX}back`;
    const { id } = await createBook(api, title);
    await openAdmin(page, "/admin/books", "Books");
    await main(page).getByRole("link", { name: title }).click();
    await expect(main(page).getByLabel("Author")).toBeVisible();
    await main(page).getByLabel("Author").fill("Somebody Else");
    const dialog = page.getByRole("dialog", { name: "Leave without saving?" });
    // Not page.goBack(), which waits for a navigation that does not come.
    const back = () => page.evaluate(() => window.history.back());

    await back();
    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/admin/books/${id}$`));
    await expect(main(page).getByLabel("Author")).toHaveValue("Somebody Else");

    await back();
    await dialog.getByRole("button", { name: "Leave" }).click();
    await expect(page).toHaveURL(/\/admin\/books$/);
    await expect(main(page).getByRole("heading", { level: 1, name: "Books" })).toBeVisible();
  });

  test("the cards stand where they should at 1280, and nothing scrolls sideways", async ({ page }) => {
    const title = `${PREFIX}layout ${"averyveryverylongword".repeat(4)}`;
    const { id } = await createBook(api, title, { chapters: ["One"] });
    await setBookStatus(api, id, "ARCHIVED"); // Delete permanently is the widest button
    await openBook(page, id, title);

    const danger = card(page, "Danger zone");
    await expectInside(button(page, "Delete permanently"), danger);
    const box = async (name: string) => (await card(page, name).boundingBox())!;
    const [d, c, details] = [await box("Danger zone"), await box("Cover"), await box("Details")];
    expect(d.x).toBe(c.x);
    expect(d.width).toBe(c.width);
    expect(d.y).toBeGreaterThanOrEqual(c.y + c.height);
    expect(details.x + details.width).toBeLessThan(d.x);

    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, "Delete permanently").click();
    const dialog = page.getByRole("dialog", { name: /permanently\?$/ });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1280, height: 800 });

    await setBookStatus(api, id, "DRAFT");
    await page.reload();
    await expectInside(button(page, "Archive book"), danger);
    await expectNoSidewaysScroll(page, [1280, 1024, 768, 700, 390, 320]);
    await page.goto("/admin/books/new");
    await expect(button(page, "Create book")).toBeVisible();
    await expectNoSidewaysScroll(page, [1280, 700, 390, 320]);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: new page, editor, dialogs`, async ({ page }) => {
      const title = `${PREFIX}axe ${theme}`;
      const { id } = await createBook(api, title, { chapters: ["One"] });
      await openAdmin(page, "/admin/books/new", "New book", theme);
      expect(await axeViolations(page)).toEqual([]);
      await button(page, "Create book").click();
      await expect(main(page).getByText("Enter a title.")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await openBook(page, id, title);
      expect(await axeViolations(page)).toEqual([]);
      await button(page, "Add genres").click();
      await expect(page.getByRole("dialog", { name: "Genres" }).getByRole("checkbox").first()).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
      await page.keyboard.press("Escape");

      await button(page, "Archive book").click();
      await expect(page.getByRole("dialog", { name: "Archive this book?" })).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(button(page, "Archive book")).toBeFocused();

      await setBookStatus(api, id, "ARCHIVED");
      await page.reload();
      await hydrated(button(page, "Delete permanently"));
      await button(page, "Delete permanently").click();
      await expect(page.getByRole("dialog", { name: /permanently\?$/ })).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("an unknown book is the not-found page", async ({ page }) => {
    const res = await page.goto("/admin/books/nope");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});

test.describe("moderator", () => {
  test.use({ storageState: authFile("moderator") });

  test("sees a book read-only, and may publish it", async ({ page }) => {
    const title = `${PREFIX}for review`;
    const { id } = await createBook(api, title, { chapters: ["One"] });
    await setBookStatus(api, id, "PENDING");
    await openBook(page, id, title);
    await expect(main(page).getByText("You can review and publish this book, but not edit it.")).toBeVisible();
    await expect(main(page).getByLabel("Title")).toBeDisabled();
    for (const name of ["Save changes", "Upload cover", "Add chapter", "Add genres", "Archive book"]) {
      await expect(button(page, name)).toHaveCount(0);
    }
    await expect(card(page, "Danger zone")).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);

    await button(page, "Publish").click();
    await expect(toast(page, "Book published.")).toBeVisible();
    await button(page, "Unpublish").click();
    await expect(toast(page, "Book unpublished.")).toBeVisible();
    expect((await getBook(api, id)).status).toBe("DRAFT");
  });
});
