import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  adminApi,
  createBook,
  expectNoSidewaysScroll,
  getBook,
  main,
  openAdmin,
  removeBooks,
  setBookStatus,
  settled,
  toast,
} from "./helpers/admin";
import { silentMp3 } from "./helpers/audio";
import { authFile, isApiReachable } from "./helpers/auth";
import { skipUnlessApi } from "./helpers/api";
import { axeViolations } from "./helpers/axe";
import { hydrated } from "./helpers/hydration";

const PREFIX = "e2e chapters ";
const LINK = "https://e2e.invalid/chapter.mp3"; // answered by page.route, never by the network

const chapters = (page: Page) => main(page).getByRole("region", { name: "Chapters", exact: true });
const titles = (page: Page) => chapters(page).getByTestId("chapter-title");
const button = (page: Page, name: string | RegExp) => chapters(page).getByRole("button", { name, exact: true });
const panel = (page: Page) => page.getByRole("form", { name: "Add chapter" });

async function choose(page: Page, chapter: string, item: string) {
  await button(page, `Options for ${chapter}`).click();
  await page.getByRole("menuitem", { name: item }).click();
}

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

  /** A draft with `names` as its chapters, opened in the editor. */
  async function draft(page: Page, name: string, names: string[], theme?: "light" | "dark") {
    const { id } = await createBook(api, PREFIX + name, { chapters: names });
    await openAdmin(page, `/admin/books/${id}`, PREFIX + name, theme);
    await hydrated(chapters(page).getByRole("heading", { name: "Chapters" }));
    return { id, saved: async () => (await getBook(api, id)).chapters.map((c) => c.title) };
  }

  test("add by link, add a second, move it up, rename, preview, delete", async ({ page }) => {
    await page.route(LINK, (route) =>
      route.fulfill({ status: 200, contentType: "audio/mpeg", body: silentMp3(30) }),
    );
    const { saved } = await draft(page, "by link", []);
    await button(page, "Add chapter").click();
    await expect(panel(page).getByLabel("Title")).toBeFocused();
    await panel(page).getByLabel("Title").fill("First");
    await panel(page).getByRole("radio", { name: "Link to a file" }).click();
    await panel(page).getByLabel("Audio URL").fill(LINK);
    await panel(page).getByLabel("Audio URL").press("Tab");
    await expect(panel(page).getByLabel("Length")).toHaveValue("0:30");
    await panel(page).getByRole("button", { name: "Add chapter" }).click();
    await expect(toast(page, "Chapter added.")).toBeVisible();
    await expect(titles(page)).toHaveText(["First"]);
    await expect(chapters(page).getByText("1 chapter · 1 min")).toBeVisible();

    // The panel stays open, ready for the next one.
    await expect(panel(page).getByLabel("Title")).toHaveValue("Chapter 2");
    await expect(panel(page).getByLabel("Title")).toBeFocused();
    await panel(page).getByRole("radio", { name: "Link to a file" }).click();
    await panel(page).getByLabel("Audio URL").fill(LINK);
    await panel(page).getByLabel("Length").fill("1:30");
    await panel(page).getByRole("button", { name: "Add chapter" }).click();
    await expect(titles(page)).toHaveText(["First", "Chapter 2"]);
    await panel(page).getByRole("button", { name: "Cancel" }).click();
    await expect(button(page, "Add chapter")).toBeFocused();

    await choose(page, "Chapter 2", "Move up");
    await expect(titles(page)).toHaveText(["Chapter 2", "First"]);
    await expect.poll(saved).toEqual(["Chapter 2", "First"]);
    await expect(button(page, "Options for Chapter 2")).toBeFocused();

    await choose(page, "Chapter 2", "Rename");
    const field = chapters(page).getByRole("textbox", { name: "Title" });
    await expect(field).toBeFocused();
    await field.fill("Second");
    await field.press("Enter");
    await expect(titles(page)).toHaveText(["Second", "First"]);
    await expect(button(page, "Options for Second")).toBeFocused();

    await button(page, "Preview Second").click();
    await expect(button(page, "Stop Second")).toBeVisible();
    await button(page, "Preview First").click(); // only one plays at a time
    await expect(button(page, "Preview Second")).toBeVisible();
    await expect(button(page, "Stop First")).toBeVisible();
    await button(page, "Stop First").click();
    await expect(chapters(page).getByRole("alert")).toHaveCount(0);

    await choose(page, "First", "Delete chapter");
    const dialog = page.getByRole("dialog", { name: 'Delete "First"?' });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(button(page, "Options for First")).toBeFocused();
    await choose(page, "First", "Delete chapter");
    await dialog.getByRole("button", { name: "Delete chapter" }).click();
    await expect(toast(page, "Chapter deleted.")).toBeVisible();
    await expect(titles(page)).toHaveText(["Second"]);
    await expect(chapters(page).getByRole("heading", { name: "Chapters" })).toBeFocused();
    expect(await saved()).toEqual(["Second"]);
  });

  test("a real upload: the browser may PUT to the storage, and the file plays back from it", async ({ page }) => {
    const { saved } = await draft(page, "upload", []);
    await button(page, "Add chapter").click();
    await panel(page).getByLabel("Title").fill("Uploaded");
    const put = page.waitForResponse((r) => r.request().method() === "PUT" && !r.url().includes("/api/"));
    const picker = page.waitForEvent("filechooser");
    await panel(page).getByRole("button", { name: "Choose audio file" }).click();
    await (await picker).setFiles({ name: "silence.mp3", mimeType: "audio/mpeg", buffer: silentMp3(5) });
    expect((await put).status()).toBe(200);
    await expect(panel(page).getByText("Uploaded", { exact: true })).toBeVisible();
    await expect(panel(page).getByLabel("Length")).toHaveValue("0:05");
    await panel(page).getByRole("button", { name: "Add chapter" }).click();
    await expect(toast(page, "Chapter added.")).toBeVisible();
    expect(await saved()).toEqual(["Uploaded"]);

    await button(page, "Preview Uploaded").click();
    await expect(button(page, "Stop Uploaded")).toBeVisible();
    // It ends by itself after its 5 seconds, without an error: the storage served the audio.
    await expect(button(page, "Preview Uploaded")).toBeVisible({ timeout: 15_000 });
    await expect(chapters(page).getByRole("alert")).toHaveCount(0);
  });

  test("a wrong file and a cancelled upload", async ({ page }) => {
    await draft(page, "cancel", []);
    await button(page, "Add chapter").click();
    const input = panel(page).locator("input[type=file]");
    await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("no") });
    await expect(panel(page).getByText("Use an MP3, M4A, AAC or OGG file.")).toBeVisible();

    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => !url.pathname.startsWith("/api/") && url.pathname.includes("/audio/"),
      async (route) => {
        await held;
        await route.abort().catch(() => {}); // already cancelled by the page
      },
    );
    await input.setInputFiles({ name: "silence.mp3", mimeType: "audio/mpeg", buffer: silentMp3(5) });
    await panel(page).getByRole("button", { name: "Cancel upload" }).click();
    release();
    await expect(panel(page).getByText(/silence\.mp3/)).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Choose audio file" })).toBeFocused();
    await expect(panel(page).getByRole("alert")).toHaveCount(0);
  });

  test("reorder with the keyboard: Space, arrows, Space, and Escape to give up", async ({ page }) => {
    const { saved } = await draft(page, "keyboard", ["A", "B", "C"]);
    const handle = button(page, "Reorder A");
    const live = page.locator("[id^=DndLiveRegion]");
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(live).toHaveText("Picked up A. It is at position 1 of 3.");
    await page.keyboard.press("ArrowDown");
    await expect(live).toHaveText("A moved to position 2.");
    await page.keyboard.press("ArrowDown");
    await expect(live).toHaveText("A moved to position 3.");
    await page.keyboard.press("Space");
    await expect(titles(page)).toHaveText(["B", "C", "A"]);
    await expect.poll(saved).toEqual(["B", "C", "A"]);
    await expect(handle).toBeFocused();

    await page.keyboard.press("Space");
    await expect(live).toHaveText("Picked up A. It is at position 3 of 3.");
    await page.keyboard.press("ArrowUp");
    await expect(live).toHaveText("A moved to position 2.");
    await page.keyboard.press("Escape");
    await expect(live).toHaveText(/^Reordering cancelled\./);
    await expect(titles(page)).toHaveText(["B", "C", "A"]);
    await page.reload();
    await expect(titles(page)).toHaveText(["B", "C", "A"]);
  });

  test("reorder by dragging the handle", async ({ page }) => {
    const { saved } = await draft(page, "drag", ["A", "B", "C"]);
    const handle = button(page, "Reorder A");
    await handle.scrollIntoViewIfNeeded();
    const from = (await handle.boundingBox())!;
    const to = (await button(page, "Reorder C").boundingBox())!;
    const x = from.x + from.width / 2;
    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, to.y + to.height / 2 + 4, { steps: 12 });
    await expect(page.locator("[id^=DndLiveRegion]")).toHaveText("A moved to position 3.");
    await page.mouse.up();
    await expect(titles(page)).toHaveText(["B", "C", "A"]);
    await expect.poll(saved).toEqual(["B", "C", "A"]);
  });

  test("the last chapter of a published book stays", async ({ page }) => {
    const { id, saved } = await draft(page, "published", ["Only"]);
    await setBookStatus(api, id, "PUBLISHED");
    await page.reload();
    await hydrated(button(page, "Options for Only"));
    await choose(page, "Only", "Delete chapter");
    await page.getByRole("dialog").getByRole("button", { name: "Delete chapter" }).click();
    await expect(
      toast(page, "A published book must keep at least one chapter. Unpublish it first."),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await saved()).toEqual(["Only"]);
    await setBookStatus(api, id, "DRAFT");
  });

  test("phone: no handles, Move up in the menu, no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const long = "Averyveryverylongchaptertitlewithoutanyspaces".repeat(3);
    await draft(page, "phone", ["A", long]);
    await expect(button(page, "Reorder A")).toHaveCount(0);
    await expect(button(page, `Options for ${long}`)).toBeVisible();
    await choose(page, "A", "Move down");
    await expect(titles(page)).toHaveText([long, "A"]);
    await button(page, "Add chapter").click();
    await expectNoSidewaysScroll(page, [390, 320, 700]);
    await choose(page, "A", "Rename");
    await expectNoSidewaysScroll(page, [390, 320]);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme}: handles, add panel, rename, dialog`, async ({ page }) => {
      await draft(page, `axe ${theme}`, ["A", "B"], theme);
      await button(page, "Add chapter").click();
      await expect(panel(page)).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await panel(page).getByLabel("Title").fill("");
      await panel(page).getByRole("radio", { name: "Link to a file" }).click();
      await panel(page).getByRole("button", { name: "Add chapter" }).click();
      await expect(panel(page).getByText("Enter a title.")).toBeVisible();
      await choose(page, "A", "Rename");
      await expect(chapters(page).getByRole("button", { name: "Save" })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await choose(page, "B", "Delete chapter");
      await expect(page.getByRole("dialog")).toBeVisible();
      await settled(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
