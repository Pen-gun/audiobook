import type { AdminBook, AdminChapter } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminBook } from "@/features/admin-books/api/use-admin-book";
import { qk } from "@/lib/query-keys";
import { FakeAudio } from "@/test/fake-audio";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: h.toast }));

import { ChapterManager } from "./components/chapter-manager";

let qc: QueryClient;
let stored: AdminBook;
let writes: unknown[];
let streams: string[];

function Live({ canEdit }: { canEdit: boolean }) {
  const { data } = useAdminBook("b1");
  return data ? <ChapterManager book={data} canEdit={canEdit} /> : null;
}

function setup(over: Partial<AdminBook> = {}, canEdit = true) {
  stored = { ...adminBookFixture, ...over };
  const setChapters = (chapters: AdminChapter[]) =>
    void (stored = { ...stored, chapters: chapters.map((c, i) => ({ ...c, order: i + 1 })) });
  server.use(
    http.get(`${API}/admin/books/b1`, () => ok({ book: stored })),
    http.get(`${API}/admin/chapters/:id/stream`, ({ params }) => {
      streams.push(String(params.id));
      return ok({ url: `https://s3.test/${params.id}.mp3`, expiresAt: null });
    }),
    http.put(`${API}/admin/books/b1/chapters/order`, async ({ request }) => {
      const body = (await request.json()) as { chapterIds: string[] };
      writes.push(body);
      setChapters(body.chapterIds.map((id) => stored.chapters.find((c) => c.id === id)!));
      return ok({ chapters: stored.chapters });
    }),
    http.patch(`${API}/admin/books/b1/chapters/:id`, async ({ request, params }) => {
      const body = (await request.json()) as { title: string };
      writes.push([params.id, body]);
      setChapters(stored.chapters.map((c) => (c.id === params.id ? { ...c, ...body } : c)));
      return ok({ chapter: stored.chapters.find((c) => c.id === params.id) });
    }),
    http.delete(`${API}/admin/books/b1/chapters/:id`, ({ params }) => {
      writes.push(["DELETE", params.id]);
      setChapters(stored.chapters.filter((c) => c.id !== params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  qc.setQueryData(qk.admin.books.detail("b1"), stored);
  const view = render(
    <QueryClientProvider client={qc}>
      <Live canEdit={canEdit} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), ...view };
}
type User = ReturnType<typeof userEvent.setup>;
const titles = () => screen.getAllByTestId("chapter-title").map((e) => e.textContent);
async function menu(user: User, title: string, item: string) {
  await user.click(screen.getByRole("button", { name: `Options for ${title}` }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
}

beforeEach(() => {
  vi.clearAllMocks();
  writes = [];
  streams = [];
  FakeAudio.install();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  for (const key of [qk.home, qk.books.list({}), qk.admin.books.list({})]) qc.setQueryData(key, {});
});

describe("chapter list", () => {
  it("counts and sums", () => {
    const { unmount } = setup();
    expect(screen.getByText("3 chapters · 1 h 12 min")).toBeInTheDocument();
    expect(titles()).toEqual(["Static", "The Relay", "Signal Lost"]);
    expect(screen.getByText("32:10")).toBeInTheDocument();
    unmount();
    setup({ chapters: adminBookFixture.chapters.slice(0, 1) });
    expect(screen.getByText("1 chapter · 33 min")).toBeInTheDocument();
  });

  it("read-only keeps the preview and nothing else", () => {
    setup({}, false);
    expect(screen.queryByRole("button", { name: "Reorder Static" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Options for Static" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add chapter" })).toBeNull();
    expect(screen.getByRole("button", { name: "Preview Static" })).toBeInTheDocument();
  });

  it("empty state", () => {
    const { unmount } = setup({ chapters: [] });
    expect(screen.getByText("No chapters yet")).toBeInTheDocument();
    expect(screen.getByText("Add the first chapter to make this book playable.")).toBeInTheDocument();
    unmount();
    setup({ chapters: [] }, false);
    expect(screen.queryByRole("button", { name: "Add chapter" })).toBeNull();
  });
});

describe("rename", () => {
  it("Enter saves, then the row and its menu button are back", async () => {
    const { user } = setup({ status: "PUBLISHED" });
    await menu(user, "Static", "Rename");
    const box = await screen.findByRole("textbox", { name: "Title" });
    await waitFor(() => expect(box).toHaveFocus());
    await user.clear(box);
    await user.type(box, "Overture{Enter}");
    await waitFor(() => expect(titles()).toEqual(["Overture", "The Relay", "Signal Lost"]));
    expect(writes).toEqual([["c1", { title: "Overture" }]]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Options for Overture" })).toHaveFocus());
    for (const key of [qk.home, qk.books.list({}), qk.admin.books.list({})])
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it("Esc reverts", async () => {
    const { user } = setup();
    await menu(user, "Static", "Rename");
    await user.type(await screen.findByRole("textbox", { name: "Title" }), "!!{Escape}");
    expect(titles()[0]).toBe("Static");
    expect(writes).toEqual([]);
  });

  it("whitespace is not a title", async () => {
    const { user } = setup();
    await menu(user, "Static", "Rename");
    const box = await screen.findByRole("textbox", { name: "Title" });
    await user.clear(box);
    await user.type(box, "   {Enter}");
    expect(await screen.findByText("Enter a title.")).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("a refusal keeps the editor open with the message", async () => {
    const { user } = setup();
    server.use(http.patch(`${API}/admin/books/b1/chapters/c1`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await menu(user, "Static", "Rename");
    await user.type(await screen.findByRole("textbox", { name: "Title" }), "!{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Static!");
    expect(h.toast.error).not.toHaveBeenCalled();
  });
});

describe("delete", () => {
  it("asks, deletes and says so", async () => {
    const { user } = setup();
    await menu(user, "Static", "Delete chapter");
    const dialog = await screen.findByRole("dialog", { name: 'Delete "Static"?' });
    expect(dialog).toHaveTextContent(
      "The audio file will be removed too. Anyone part-way through it will resume at the start of the next chapter. This can't be undone.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Delete chapter" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith("Chapter deleted."));
    expect(writes).toEqual([["DELETE", "c1"]]);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Chapters" })).toHaveFocus());
    expect(titles()).toEqual(["The Relay", "Signal Lost"]);
    expect(screen.getByText("2 chapters · 40 min")).toBeInTheDocument();
    expect(qc.getQueryState(qk.admin.books.list({}))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(qk.home)?.isInvalidated).toBe(false); // a draft: listeners saw nothing
  });

  it("LAST_CHAPTER", async () => {
    const { user } = setup({ status: "PUBLISHED", chapters: adminBookFixture.chapters.slice(0, 1) });
    server.use(http.delete(`${API}/admin/books/b1/chapters/c1`, () => fail(409, "x", "LAST_CHAPTER")));
    await menu(user, "Static", "Delete chapter");
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete chapter" }));
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledExactlyOnceWith(
        "A published book must keep at least one chapter. Unpublish it first.",
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(titles()).toEqual(["Static"]);
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("any other refusal stays in the dialog", async () => {
    const { user } = setup();
    server.use(http.delete(`${API}/admin/books/b1/chapters/c1`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await menu(user, "Static", "Delete chapter");
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete chapter" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Forbidden");
    expect(qc.getQueryData<AdminBook>(qk.admin.books.detail("b1"))?.chapters).toHaveLength(3);
  });
});

describe("reorder", () => {
  const list = () => screen.getByRole("list", { name: "Chapters" });
  /** Holds each PUT until it is released, in order. */
  function holdOrders() {
    const held: (() => void)[] = [];
    server.use(
      http.put(`${API}/admin/books/b1/chapters/order`, async ({ request }) => {
        const body = (await request.json()) as { chapterIds: string[] };
        writes.push(body);
        await new Promise<void>((r) => held.push(r));
        stored = { ...stored, chapters: body.chapterIds.map((id, i) => ({ ...stored.chapters.find((c) => c.id === id)!, order: i + 1 })) };
        return ok({ chapters: stored.chapters });
      }),
    );
    return held;
  }

  it("Move down sends the whole new order and says where the chapter is", async () => {
    const { user } = setup();
    await menu(user, "Static", "Move down");
    expect(titles()).toEqual(["The Relay", "Static", "Signal Lost"]);
    expect(screen.getByText("Static moved to position 2.")).toHaveAttribute("role", "status");
    await waitFor(() => expect(writes).toEqual([{ chapterIds: ["c2", "c1", "c3"] }]));
    await waitFor(() => expect(list()).not.toHaveAttribute("aria-busy"));
    expect(titles()).toEqual(["The Relay", "Static", "Signal Lost"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Options for Static" })).toHaveFocus());
  });

  it("the first has no Move up, the last no Move down", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Options for Static" }));
    expect(screen.queryByRole("menuitem", { name: "Move up" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Move down" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Options for Signal Lost" }));
    expect(screen.getByRole("menuitem", { name: "Move up" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Move down" })).toBeNull();
  });

  it("a failure reverts and says so", async () => {
    const { user } = setup();
    server.use(http.put(`${API}/admin/books/b1/chapters/order`, () => fail(500, "x")));
    await menu(user, "Static", "Move down");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledExactlyOnceWith("We couldn't save the new order."));
    expect(titles()).toEqual(["Static", "The Relay", "Signal Lost"]);
  });

  it("ORDER_MISMATCH reloads the chapters", async () => {
    const { user } = setup();
    server.use(http.put(`${API}/admin/books/b1/chapters/order`, () => fail(400, "x", "ORDER_MISMATCH")));
    stored = { ...stored, chapters: [...stored.chapters, { ...stored.chapters[0]!, id: "c4", title: "Added elsewhere", order: 4 }] };
    await menu(user, "Static", "Move down");
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledExactlyOnceWith(
        "The chapters changed in another tab. We've reloaded them.",
      ),
    );
    await waitFor(() => expect(titles()).toEqual(["Static", "The Relay", "Signal Lost", "Added elsewhere"]));
  });

  it("rapid reorders: the second waits for the first and builds on it", async () => {
    const { user } = setup();
    const orders = holdOrders();
    await menu(user, "Static", "Move down");
    await waitFor(() => expect(orders).toHaveLength(1));
    expect(list()).toHaveAttribute("aria-busy", "true");
    await menu(user, "Static", "Move down");
    expect(titles()).toEqual(["The Relay", "Signal Lost", "Static"]);
    expect(writes).toHaveLength(1);
    orders[0]!();
    await waitFor(() => expect(orders).toHaveLength(2));
    // The first answer is the older order: it must not show.
    expect(titles()).toEqual(["The Relay", "Signal Lost", "Static"]);
    orders[1]!();
    await waitFor(() => expect(list()).not.toHaveAttribute("aria-busy"));
    expect(writes).toEqual([{ chapterIds: ["c2", "c1", "c3"] }, { chapterIds: ["c2", "c3", "c1"] }]);
    expect(titles()).toEqual(["The Relay", "Signal Lost", "Static"]);
  });

  it("three quick moves send the last order once, not every step", async () => {
    const { user } = setup();
    const orders = holdOrders();
    await menu(user, "Static", "Move down");
    await waitFor(() => expect(orders).toHaveLength(1));
    await menu(user, "Static", "Move down");
    await menu(user, "Static", "Move up");
    await menu(user, "Static", "Move up");
    orders[0]!();
    await waitFor(() => expect(orders).toHaveLength(2));
    orders[1]!();
    await waitFor(() => expect(list()).not.toHaveAttribute("aria-busy"));
    expect(writes).toEqual([{ chapterIds: ["c2", "c1", "c3"] }, { chapterIds: ["c1", "c2", "c3"] }]);
  });

  it("rapid reorders: the first fails, so the order is the server's last one", async () => {
    const { user } = setup();
    let refuse!: () => void;
    const gate = new Promise<void>((r) => (refuse = r));
    server.use(
      http.put(`${API}/admin/books/b1/chapters/order`, async ({ request }) => {
        writes.push(await request.json());
        await gate;
        return fail(500, "x");
      }),
    );
    await menu(user, "Static", "Move down");
    await menu(user, "Static", "Move down");
    refuse();
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    await waitFor(() => expect(qc.isMutating()).toBe(0));
    expect(titles()).toEqual(["Static", "The Relay", "Signal Lost"]);
    expect(writes).toHaveLength(1); // the second was built on an order that was never saved
    expect(h.toast.error).toHaveBeenCalledExactlyOnceWith("We couldn't save the new order.");
  });

  it("a move waits for the write before it", async () => {
    const { user } = setup();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.patch(`${API}/admin/books/b1/chapters/c3`, async () => {
        await gate;
        return ok({ chapter: { ...stored.chapters[2]!, title: "End" } });
      }),
    );
    await menu(user, "Signal Lost", "Rename");
    await user.type(await screen.findByRole("textbox", { name: "Title" }), "!{Enter}");
    await menu(user, "Static", "Move down");
    expect(writes).toEqual([]); // queued behind the rename
    release();
    await waitFor(() => expect(writes).toEqual([{ chapterIds: ["c2", "c1", "c3"] }]));
  });

  it("a failed reorder undoes the order only, not a rename saved meanwhile", async () => {
    const { user } = setup();
    let refuse!: () => void;
    const gate = new Promise<void>((r) => (refuse = r));
    server.use(
      http.put(`${API}/admin/books/b1/chapters/order`, async () => {
        await gate;
        return fail(500, "x");
      }),
    );
    await menu(user, "Static", "Move down");
    await menu(user, "Signal Lost", "Rename");
    const box = await screen.findByRole("textbox", { name: "Title" });
    await user.type(box, "!{Enter}"); // queued behind the reorder
    refuse();
    await waitFor(() => expect(titles()).toEqual(["Static", "The Relay", "Signal Lost!"]));
    expect(writes).toEqual([["c3", { title: "Signal Lost!" }]]);
  });

  it("works by keyboard, with announcements", async () => {
    vi.spyOn(HTMLLIElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLLIElement) {
      const top = [...this.parentElement!.children].indexOf(this) * 56;
      return { x: 0, y: top, top, left: 0, width: 600, height: 56, right: 600, bottom: top + 56, toJSON() {} } as DOMRect;
    });
    const { user } = setup();
    const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    screen.getByRole("button", { name: "Reorder Static" }).focus();
    await user.keyboard(" ");
    await tick();
    expect(screen.getByText("Picked up Static. It is at position 1 of 3.")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    await tick();
    expect(screen.getByText("Static moved to position 2.")).toBeInTheDocument();
    await user.keyboard(" ");
    await tick();
    await waitFor(() => expect(writes).toEqual([{ chapterIds: ["c2", "c1", "c3"] }]));
    expect(titles()).toEqual(["The Relay", "Static", "Signal Lost"]);

    await user.keyboard(" ");
    await tick();
    await user.keyboard("{ArrowUp}");
    await tick();
    await user.keyboard("{Escape}");
    await tick();
    expect(titles()).toEqual(["The Relay", "Static", "Signal Lost"]);
    expect(writes).toHaveLength(1);
    vi.restoreAllMocks();
  });
});

describe("a refusal", () => {
  const forbid = () => fail(403, "Forbidden", "FORBIDDEN");
  it.each(["rename", "delete", "reorder", "preview"])("of a %s reads the permissions again", async (action) => {
    const { user } = setup();
    qc.setQueryData(qk.permissions, { isSuperAdmin: false, permissions: [] });
    server.use(
      http.patch(`${API}/admin/books/b1/chapters/:id`, forbid),
      http.delete(`${API}/admin/books/b1/chapters/:id`, forbid),
      http.put(`${API}/admin/books/b1/chapters/order`, forbid),
      http.get(`${API}/admin/chapters/:id/stream`, forbid),
    );
    if (action === "preview") await user.click(screen.getByRole("button", { name: "Preview Static" }));
    if (action === "reorder") await menu(user, "Static", "Move down");
    if (action === "rename") {
      await menu(user, "Static", "Rename");
      await user.type(await screen.findByRole("textbox", { name: "Title" }), "!{Enter}");
    }
    if (action === "delete") {
      await menu(user, "Static", "Delete chapter");
      await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete chapter" }));
    }
    await waitFor(() => expect(qc.getQueryState(qk.permissions)?.isInvalidated).toBe(true));
  });
});

describe("preview", () => {
  const press = (user: User, name: string) => user.click(screen.getByRole("button", { name }));

  it("plays the admin stream and toggles to Stop", async () => {
    const { user } = setup({}, false);
    await press(user, "Preview Static");
    const stop = await screen.findByRole("button", { name: "Stop Static" });
    await waitFor(() => expect(FakeAudio.playing().map((a) => a.src)).toEqual(["https://s3.test/c1.mp3"]));
    expect(streams).toEqual(["c1"]);
    await user.click(stop);
    expect(FakeAudio.playing()).toEqual([]);
    expect(screen.getByRole("button", { name: "Preview Static" })).toBeInTheDocument();
  });

  it("one at a time, also when the first URL arrives late", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.get(`${API}/admin/chapters/c2/stream`, async () => {
        await gate;
        return ok({ url: "https://s3.test/c2.mp3", expiresAt: null });
      }),
    );
    await press(user, "Preview The Relay");
    expect(FakeAudio.playing()).toEqual([]);
    await press(user, "Preview Signal Lost");
    await waitFor(() => expect(FakeAudio.playing().map((a) => a.src)).toEqual(["https://s3.test/c3.mp3"]));
    release();
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    expect(FakeAudio.playing().map((a) => a.src)).toEqual(["https://s3.test/c3.mp3"]);
    expect(screen.getAllByRole("button", { name: /^Stop / })).toHaveLength(1);
  });

  it("the end of the audio is a stop", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    FakeAudio.all[0]!.emit("ended");
    expect(screen.getByRole("button", { name: "Preview Static" })).toBeInTheDocument();
  });

  it("stops on unmount, even while loading", async () => {
    const a = setup();
    await press(a.user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    a.unmount();
    expect(FakeAudio.playing()).toEqual([]);
    const b = setup();
    await press(b.user, "Preview Static");
    b.unmount();
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
    expect(FakeAudio.playing()).toEqual([]);
  });

  it("deleting the previewing chapter stops it", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    await menu(user, "Static", "Delete chapter");
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete chapter" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith("Chapter deleted."));
    expect(FakeAudio.playing()).toEqual([]);
  });

  it("stops when the chapter leaves the list some other way", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    stored = { ...stored, chapters: stored.chapters.slice(1) };
    await act(() => qc.invalidateQueries({ queryKey: qk.admin.books.detail("b1") }));
    await waitFor(() => expect(titles()).toEqual(["The Relay", "Signal Lost"]));
    expect(FakeAudio.playing()).toEqual([]);
  });

  it("stops when its row is renamed, which hides the Stop button", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    await menu(user, "The Relay", "Rename");
    await screen.findByRole("textbox", { name: "Title" });
    expect(FakeAudio.playing()).toHaveLength(1);
    await menu(user, "Static", "Rename");
    await waitFor(() => expect(screen.getAllByRole("textbox", { name: "Title" })).toHaveLength(2));
    expect(FakeAudio.playing()).toEqual([]);
  });

  it("AUDIO_MISSING shows on its row until the next preview", async () => {
    const { user } = setup();
    server.use(http.get(`${API}/admin/chapters/c1/stream`, () => fail(404, "Chapter has no audio", "AUDIO_MISSING")));
    await press(user, "Preview Static");
    expect(await screen.findByText("No audio file for this chapter.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview Static" })).toBeInTheDocument();
    await press(user, "Preview The Relay");
    expect(screen.queryByText("No audio file for this chapter.")).toBeNull();
  });

  it("audio that will not play says so", async () => {
    const { user } = setup();
    await press(user, "Preview Static");
    await waitFor(() => expect(FakeAudio.playing()).toHaveLength(1));
    FakeAudio.all[0]!.emit("error");
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't play this chapter.");
    expect(FakeAudio.playing()).toEqual([]);
  });
});
