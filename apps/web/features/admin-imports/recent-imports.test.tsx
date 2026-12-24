import type { ImportJob } from "@audiobook/shared";
import { focusManager, type QueryClient } from "@tanstack/react-query";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API, fail, ok } from "@/test/msw/envelope";
import { job, result, setup } from "./imports-test-setup";

const h = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: h.push }),
  usePathname: () => "/admin/imports",
}));

const table = () => screen.findByRole("table", { name: "Recent imports" });
const row = async (id: string) => within((await within(await table()).findByText(id)).closest("tr")!);
const finished = "Import finished. The book is ready as a draft.";

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  toast.dismiss();
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

describe("recent imports", () => {
  it("shows each status, the start time and what came of it", async () => {
    const started = new Date(2026, 11, 24, 9, 5).toISOString();
    setup({
      jobs: [
        job({ id: "j1", externalId: "1", status: "QUEUED", createdAt: started }),
        job({ id: "j2", externalId: "2", status: "RUNNING" }),
        job({ id: "j3", externalId: "3", status: "DONE", bookId: "b3", title: "Moby-Dick" }),
        job({ id: "j4", externalId: "4", status: "FAILED", error: "No audio" }),
      ],
    });
    const queued = await row("#1");
    expect(queued.getByText("Queued")).toBeInTheDocument();
    expect(queued.getByText("24 Dec 2026, 09:05")).toBeInTheDocument();
    expect((await row("#2")).getByText("Running")).toBeInTheDocument();
    const done = await row("#3");
    expect(done.getByText("Done")).toBeInTheDocument();
    expect(done.getByText("Moby-Dick")).toBeInTheDocument();
    expect(done.getByRole("link", { name: /^Open book/ })).toHaveAttribute("href", "/admin/books/b3");
    const failed = await row("#4");
    expect(failed.getByText("Failed")).toBeInTheDocument();
    expect(failed.queryByRole("link")).not.toBeInTheDocument();
  });

  it("clamps a long error until it is opened", async () => {
    const error = "e".repeat(500);
    setup({ jobs: [job({ status: "FAILED", error })] });
    const text = await screen.findByText(error);
    expect(text).toHaveClass("line-clamp-2");
    await userEvent.click(screen.getByRole("button", { name: "Show error" }));
    expect(text).not.toHaveClass("line-clamp-2");
    await userEvent.click(screen.getByRole("button", { name: "Hide error" }));
    expect(text).toHaveClass("line-clamp-2");
  });

  it("names a job by its title, else by the search it came from, else by its id alone", async () => {
    setup({ url: "?q=dumas", results: [result({ externalId: "900" })], jobs: [job({ externalId: "901" })] });
    const unknown = await row("#901");
    expect(unknown.queryByText("The Count of Monte Cristo")).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: /^Import The Count/ }));
    expect((await row("#900")).getByText("The Count of Monte Cristo")).toBeInTheDocument();
  });

  it("links to the book only for people who can open the editor", async () => {
    setup({
      jobs: [job({ status: "DONE", bookId: "b1" })],
      permissions: { isSuperAdmin: false, permissions: ["book:import"] },
    });
    expect((await row("#4711")).queryByRole("link")).not.toBeInTheDocument();
  });

  it("says when there are none", async () => {
    setup();
    expect(await screen.findByText("No imports yet.")).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    setup({ handlers: [http.get(`${API}/admin/imports`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load imports.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No imports yet.")).toBeInTheDocument();
  });

  it("loads more", async () => {
    setup({
      handlers: [
        http.get(`${API}/admin/imports`, ({ request }) => {
          const params = new URL(request.url).searchParams;
          expect(params.get("limit")).toBe("20");
          return params.get("cursor") === "c1"
            ? ok({ items: [job({ id: "j2", externalId: "2", status: "DONE" })], nextCursor: null })
            : ok({ items: [job({ externalId: "1", status: "DONE" })], nextCursor: "c1" });
        }),
      ],
    });
    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect((await row("#2")).getByText("Done")).toBeInTheDocument();
    expect(await row("#1")).toBeTruthy();
  });
});

describe("polling", () => {
  // Only the interval is faked: the poll is one, while requests and React keep running for real.
  beforeEach(() => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] }));

  let client: QueryClient;
  /** Waits for the requests that are running, however long they take, and for React to show the answer. */
  const settle = () =>
    act(async () => {
      do await new Promise((r) => setTimeout(r, 40));
      while (client.isFetching() > 0);
      await new Promise((r) => setTimeout(r, 20));
    });
  const tick = async (ms: number) => {
    await act(async () => void vi.advanceTimersByTime(ms));
    await settle();
  };
  async function start(jobs: ImportJob[]) {
    const view = setup({ jobs });
    client = view.qc;
    await settle();
    expect(view.reads.jobs).toBe(1);
    return view;
  }

  it.each(["QUEUED", "RUNNING"] as const)("polls every 5 seconds while a job is %s", async (status) => {
    const { reads } = await start([job({ status })]);
    await tick(4900);
    expect(reads.jobs).toBe(1);
    await tick(100);
    expect(reads.jobs).toBe(2);
    await tick(5000);
    expect(reads.jobs).toBe(3);
  });

  it("stops polling when done, and toasts the change with a way to open the book", async () => {
    const { db, reads, qc } = await start([job({ status: "RUNNING" })]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    db.jobs = [job({ status: "DONE", bookId: "b1" })];
    await tick(5000);
    expect(reads.jobs).toBe(2);
    expect(await screen.findAllByText(finished)).toHaveLength(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "books"] });
    await tick(20_000);
    expect(reads.jobs).toBe(2);
    screen.getByRole("button", { name: "Open" }).click();
    expect(h.push).toHaveBeenCalledWith("/admin/books/b1");
  });

  it("stops polling when the job failed, without a toast", async () => {
    const { db, reads } = await start([job({ status: "RUNNING" })]);
    db.jobs = [job({ status: "FAILED", error: "Boom" })];
    await tick(5000);
    await tick(20_000);
    expect(reads.jobs).toBe(2);
    expect(screen.queryByText(finished)).not.toBeInTheDocument();
  });

  it("no toast for already done, and no polling", async () => {
    const { reads } = await start([job({ status: "DONE", bookId: "b1" })]);
    await tick(20_000);
    expect(reads.jobs).toBe(1);
    expect(screen.queryByText(finished)).not.toBeInTheDocument();
  });

  it("stops on unmount", async () => {
    const { reads, unmount } = await start([job({ status: "RUNNING" })]);
    unmount();
    await tick(20_000);
    expect(reads.jobs).toBe(1);
  });

  it("pauses in a hidden tab and goes on when it is shown again", async () => {
    const { reads } = await start([job({ status: "RUNNING" })]);
    act(() => focusManager.setFocused(false));
    await tick(20_000);
    expect(reads.jobs).toBe(1);
    act(() => focusManager.setFocused(true));
    await tick(5000);
    expect(reads.jobs).toBe(2);
  });

  it("keeps the list, and polling, after a failed poll", async () => {
    const { reads, db } = await start([job({ status: "RUNNING" })]);
    let failures = 0;
    const { server } = await import("@/test/msw/server");
    server.use(
      http.get(`${API}/admin/imports`, () => {
        failures += 1;
        return fail(400, "Bad");
      }, { once: true }),
    );
    await tick(5000);
    expect(failures).toBe(1);
    expect(screen.getByText("Running")).toBeInTheDocument();
    db.jobs = [job({ status: "DONE", bookId: "b1" })];
    await tick(5000);
    expect(reads.jobs).toBe(2);
    expect(await screen.findByText(finished)).toBeInTheDocument();
  });
});
