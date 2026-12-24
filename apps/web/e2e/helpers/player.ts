import { expect, type Page } from "@playwright/test";
import { API_URL } from "../../lib/env";

/**
 * Starts the demo book on the fixture page from the saved position given here. The real progress row is never
 * read: specs share one account and run in parallel, so what is saved there depends on the others.
 */
export async function playBook(
  page: Page,
  resume: { order: number; positionSec: number } = { order: 0, positionSec: 0 },
) {
  const res = await (await page.request.get(`${API_URL}/api/books/the-silent-signal`)).json();
  const chapters: { id: string }[] = res.data.book.chapters;
  const chapterId = chapters.at(resume.order)!.id;
  await page.route("**/api/progress/*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            statusCode: 200,
            data: { progress: { chapterId, positionSec: resume.positionSec, completedAt: null } },
            message: "OK",
            success: true,
          }),
        })
      : route.continue(),
  );
  await page.goto("/e2e-fixtures/player");
  await page.getByRole("button", { name: "Play book" }).click();
  await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
  return { chapters };
}
