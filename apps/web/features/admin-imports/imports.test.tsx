import type { ImportJob } from "@audiobook/shared";
import type { InfiniteData } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { API, fail, ok } from "@/test/msw/envelope";
import { job, result, setup } from "./imports-test-setup";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/admin/imports",
}));

afterEach(() => toast.dismiss());

const box = () => screen.getByRole("searchbox", { name: "Search LibriVox" });
const hint = "Search for a title or author to see what's available.";
const row = async (title = "The Count of Monte Cristo") =>
  within((await within(await screen.findByRole("table", { name: "Search results" })).findByText(title)).closest("tr")!);

describe("LibriVox search", () => {
  it("an empty search sends no request", async () => {
    const { searches, updates } = setup();
    expect(screen.getByText(hint)).toBeInTheDocument();
    await userEvent.type(box(), "   {Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(searches).toEqual([]);
    expect(updates).toHaveLength(0);
    expect(screen.getByText(hint)).toBeInTheDocument();
  });

  it("trims q, and searches only when submitted", async () => {
    const { searches, updates } = setup();
    await userEvent.type(box(), "  dumas ");
    await new Promise((r) => setTimeout(r, 400));
    expect(searches).toEqual([]);
    await userEvent.type(box(), "{Enter}");
    await row();
    expect(searches).toEqual(["dumas"]);
    expect(updates.at(-1)?.searchParams.get("q")).toBe("dumas");
    await userEvent.type(box(), "x");
    expect(searches).toEqual(["dumas"]);
  });

  it("runs the search in the URL, and again when the same words are submitted", async () => {
    const { searches } = setup({ url: "?q=dumas" });
    expect(box()).toHaveValue("dumas");
    await row();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(searches).toEqual(["dumas", "dumas"]));
  });

  it("shows author, language, length and sections", async () => {
    setup({ url: "?q=dumas" });
    const cells = await row();
    expect(cells.getByText("Alexandre Dumas")).toBeInTheDocument();
    expect(cells.getByText("English")).toBeInTheDocument();
    expect(cells.getByText("47 h 2 min")).toBeInTheDocument();
    expect(cells.getByRole("cell", { name: /^117/ })).toBeInTheDocument();
  });

  it("zero length shows a dash", async () => {
    setup({ url: "?q=dumas", results: [result({ totalTimeSecs: 0 })] });
    expect((await row()).getByText("—")).toBeInTheDocument();
  });

  it("says when nothing matches", async () => {
    setup({ url: "?q=zzz", results: [] });
    const text = 'Nothing on LibriVox matches "zzz".';
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(text));
    expect(screen.getAllByText(text)).toHaveLength(2); // once to read, once announced
  });

  it("LIBRIVOX_UNAVAILABLE: says so after one request, and tries again on demand", async () => {
    let calls = 0;
    setup({
      url: "?q=dumas",
      handlers: [
        http.get(`${API}/admin/imports/search`, () => {
          calls += 1;
          return calls === 1
            ? fail(502, "LibriVox is unavailable", "LIBRIVOX_UNAVAILABLE")
            : ok({ results: [result()] });
        }),
      ],
    });
    expect(await screen.findByText("LibriVox isn't responding. Try again in a minute.")).toBeInTheDocument();
    expect(calls).toBe(1);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await row();
  });

  it("any other failure has its own message", async () => {
    setup({ url: "?q=dumas", handlers: [http.get(`${API}/admin/imports/search`, () => fail(400, "Bad"))] });
    expect(await screen.findByText("We couldn't search LibriVox.")).toBeInTheDocument();
  });
});

describe("starting an import", () => {
  it("double click starts one job: Import, Starting…, Queued", async () => {
    const { started, qc } = setup({ url: "?q=dumas" });
    const cells = await row();
    const button = cells.getByRole("button", { name: "Import The Count of Monte Cristo" });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await cells.findByText("Starting…")).toBeInTheDocument();
    // The same element all along, so focus never drops out of the row, and one live region for all rows.
    expect(button).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Starting…: The Count of Monte Cristo");
    expect(await cells.findByText("Queued")).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleName("Queued: The Count of Monte Cristo");
    expect(screen.getByRole("status")).toHaveTextContent("Queued: The Count of Monte Cristo");
    fireEvent.click(button);
    expect(await screen.findByText("Import started.")).toBeInTheDocument();
    expect(started).toEqual([{ externalId: "4711", copyToStorage: false }]);
    const list = qc.getQueryData<InfiniteData<{ items: ImportJob[] }>>(qk.admin.imports.list);
    expect(list?.pages[0]?.items.map((j) => j.id)).toEqual(["job-4711"]);
  });

  it("starts two different books at the same time", async () => {
    const { started } = setup({
      url: "?q=dumas",
      results: [result(), result({ externalId: "88", title: "Moby-Dick" })],
      handlers: [],
    });
    const first = await row();
    const second = await row("Moby-Dick");
    fireEvent.click(first.getByRole("button"));
    fireEvent.click(second.getByRole("button"));
    expect(await first.findByText("Queued")).toBeInTheDocument();
    expect(await second.findByText("Queued")).toBeInTheDocument();
    expect(started).toHaveLength(2);
  });

  it("stays Starting… when the search is run again meanwhile", async () => {
    let posts = 0;
    setup({
      url: "?q=dumas",
      handlers: [
        http.post(`${API}/admin/imports`, async () => {
          posts += 1;
          await delay(400);
          return ok({ job: job() }, 201);
        }),
      ],
    });
    fireEvent.click((await row()).getByRole("button"));
    await userEvent.clear(box());
    await userEvent.type(box(), "monte{Enter}");
    expect(await (await row()).findByText("Starting…")).toBeInTheDocument();
    expect(await (await row()).findByText("Queued")).toBeInTheDocument();
    expect(posts).toBe(1);
  });

  it("sends the copy option", async () => {
    const { started } = setup({ url: "?q=dumas" });
    const copy = screen.getByRole("checkbox", { name: "Copy audio to our storage" });
    expect(copy).not.toBeChecked();
    expect(copy).toHaveAccessibleDescription(
      "Off: chapters stream from LibriVox's servers. On: we download every file first, which is slower and uses storage.",
    );
    await userEvent.click(copy);
    await userEvent.click((await row()).getByRole("button"));
    await waitFor(() => expect(started).toEqual([{ externalId: "4711", copyToStorage: true }]));
  });

  it("shows Imported for a book we have", async () => {
    setup({ url: "?q=dumas", results: [result({ alreadyImported: true })] });
    const cells = await row();
    expect(cells.getByText("Imported")).toBeInTheDocument();
    expect(cells.getByRole("button")).toHaveAttribute("aria-disabled", "true");
  });

  it.each([
    ["QUEUED", "Queued"],
    ["RUNNING", "Queued"],
  ] as const)("a recording with a %s job cannot be started again", async (status, text) => {
    setup({ url: "?q=dumas", jobs: [job({ status })] });
    const cells = await row();
    expect(await cells.findByText(text)).toBeInTheDocument();
    expect(cells.getByRole("button")).toHaveAttribute("aria-disabled", "true");
  });

  it("a book that was imported once and then deleted can be imported again", async () => {
    const { reads, started } = setup({ url: "?q=dumas", jobs: [job({ status: "DONE", bookId: "deleted" })] });
    const cells = await row();
    await waitFor(() => expect(reads.jobs).toBe(1));
    await screen.findByText("Done");
    await userEvent.click(cells.getByRole("button", { name: /^Import / }));
    await waitFor(() => expect(started).toHaveLength(1));
  });

  it("a finished job marks its recording as imported in the results on screen", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { db } = setup({ url: "?q=dumas", jobs: [job({ status: "RUNNING" })] });
    const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));
    await settle();
    db.jobs = [job({ status: "DONE", bookId: "b1" })];
    await act(async () => void vi.advanceTimersByTime(5000));
    await settle();
    vi.useRealTimers();
    expect((await row()).getByText("Imported")).toBeInTheDocument();
  });

  it("a failed import can be started again", async () => {
    const { reads } = setup({ url: "?q=dumas", jobs: [job({ status: "FAILED", error: "Boom" })] });
    await waitFor(() => expect(reads.jobs).toBe(1));
    await userEvent.click((await row()).getByRole("button"));
    expect(await (await row()).findByText("Queued")).toBeInTheDocument();
  });

  it("ALREADY_IMPORTED: the row says Imported, with one toast", async () => {
    const { reads } = setup({
      url: "?q=dumas",
      handlers: [
        http.post(`${API}/admin/imports`, () =>
          fail(409, "This LibriVox book is already imported or being imported", "ALREADY_IMPORTED"),
        ),
      ],
    });
    const cells = await row();
    await userEvent.click(cells.getByRole("button"));
    expect(await cells.findByText("Imported")).toBeInTheDocument();
    expect(await screen.findByText("This book is already imported or being imported.")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(1);
    // Someone else started it: their job belongs in the list below.
    await waitFor(() => expect(reads.jobs).toBeGreaterThan(1));
  });

  it("after ALREADY_IMPORTED, a job that turns up in the list says more than the remembered answer", async () => {
    let refused = false;
    setup({
      url: "?q=dumas",
      handlers: [
        http.post(`${API}/admin/imports`, () => {
          refused = true;
          return fail(409, "Already", "ALREADY_IMPORTED");
        }),
        http.get(`${API}/admin/imports`, () => ok({ items: refused ? [job({ status: "RUNNING" })] : [], nextCursor: null })),
      ],
    });
    const cells = await row();
    await userEvent.click(cells.getByRole("button"));
    expect(await cells.findByText("Queued")).toBeInTheDocument();
    expect(cells.queryByText("Imported")).not.toBeInTheDocument();
  });

  it("a new search forgets a remembered ALREADY_IMPORTED", async () => {
    setup({
      url: "?q=dumas",
      handlers: [http.post(`${API}/admin/imports`, () => fail(409, "Already", "ALREADY_IMPORTED"))],
    });
    const cells = await row();
    await userEvent.click(cells.getByRole("button"));
    expect(await cells.findByText("Imported")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 5));
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await cells.findByText("Import")).toBeInTheDocument();
  });

  it("any other failure puts Import back and toasts once", async () => {
    setup({ url: "?q=dumas", handlers: [http.post(`${API}/admin/imports`, () => fail(500, "Boom"))] });
    const cells = await row();
    await userEvent.click(cells.getByRole("button"));
    expect(await screen.findAllByText("Boom")).toHaveLength(1);
    expect(await cells.findByRole("button", { name: /^Import/ })).toBeEnabled();
  });

  it("is Queued even when the job list could not be loaded", async () => {
    setup({ url: "?q=dumas", handlers: [http.get(`${API}/admin/imports`, () => fail(400, "Bad"))] });
    const cells = await row();
    await userEvent.click(cells.getByRole("button"));
    expect(await cells.findByText("Queued")).toBeInTheDocument();
  });
});
