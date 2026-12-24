import type { AdminBook, BookStatus, PermissionKey, Permissions } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({
  replace: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: h.replace }) }));
vi.mock("sonner", () => ({ toast: h.toast }));

import { BookEditor } from "./components/book-editor";

const SUPER: Permissions = { isSuperAdmin: true, permissions: [] };
const holder = (...permissions: PermissionKey[]): Permissions => ({ isSuperAdmin: false, permissions });

let qc: QueryClient;
let writes: unknown[];
let detailReads: number;

function setup(over: Partial<AdminBook> = {}, permissions = SUPER, meId = "u1") {
  let stored = { ...adminBookFixture, ...over };
  server.use(
    http.get(`${API}/me`, () => ok({ user: { id: meId, name: "Ada" }, roles: [] })),
    http.get(`${API}/me/permissions`, () => ok(permissions)),
    http.get(`${API}/genres`, () => ok({ genres: [] })),
    http.get(`${API}/admin/books/b1`, () => {
      detailReads += 1;
      return ok({ book: stored });
    }),
    http.post(`${API}/admin/books/b1/status`, async ({ request }) => {
      const body = (await request.json()) as { status: BookStatus };
      writes.push(body);
      stored = { ...stored, ...body };
      return ok({ book: stored });
    }),
    http.delete(`${API}/admin/books/b1`, () => {
      writes.push("DELETE");
      return new HttpResponse(null, { status: 204 });
    }),
  );
  qc.setQueryData(qk.admin.books.detail("b1"), stored);
  const view = render(
    <QueryClientProvider client={qc}>
      <BookEditor id="b1" access={{ meId, permissions }} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), ...view };
}
const PUBLIC = [qk.home, qk.books.list({}), qk.books.detail("other"), qk.library.shelf("saved"), qk.admin.books.list({})];

beforeEach(() => {
  vi.clearAllMocks();
  writes = [];
  detailReads = 0;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  for (const key of [...PUBLIC, qk.books.detail("the-silent-signal")]) qc.setQueryData(key, {});
});

describe("archive", () => {
  it("archive dialog", async () => {
    const { user } = setup({ status: "PUBLISHED" });
    await user.click(screen.getByRole("button", { name: "Archive book" }));
    const dialog = screen.getByRole("dialog", { name: "Archive this book?" });
    expect(dialog).toHaveTextContent("It will be hidden from listeners. You can restore it later.");
    await user.click(within(dialog).getByRole("button", { name: "Archive book" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith("Book archived."));
    expect(writes).toEqual([{ status: "ARCHIVED" }]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Danger zone" })).toHaveFocus());
    expect(screen.getByText("Archived")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archive book" })).toBeNull();
    for (const key of PUBLIC) expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(qk.books.detail("the-silent-signal"))).toBeUndefined();
  });

  it("cancel archives nothing", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Archive book" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(writes).toEqual([]);
  });

  it("a refusal stays in the dialog and changes nothing", async () => {
    const { user } = setup();
    server.use(http.post(`${API}/admin/books/b1/status`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.click(screen.getByRole("button", { name: "Archive book" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Archive book" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Forbidden");
    expect(h.toast).not.toHaveBeenCalled();
    expect(qc.getQueryData<AdminBook>(qk.admin.books.detail("b1"))?.status).toBe("DRAFT");
  });

  it("needs delete rights on this book", () => {
    const { unmount } = setup({}, holder("book:update:any", "book:publish"));
    expect(screen.queryByRole("region", { name: "Danger zone" })).toBeNull();
    unmount();
    setup({}, holder("book:update:own", "book:delete:own"), "u2");
    expect(screen.queryByRole("region", { name: "Danger zone" })).toBeNull();
  });
});

describe("delete permanently", () => {
  it("delete only for super admin on archived", async () => {
    const draft = setup();
    expect(screen.queryByRole("button", { name: "Delete permanently" })).toBeNull();
    draft.unmount();
    const editor = setup({ status: "ARCHIVED" }, holder("book:update:any", "book:delete:any", "book:publish"));
    expect(screen.queryByRole("button", { name: "Delete permanently" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Danger zone" })).toBeNull();
    editor.unmount();
    setup({ status: "ARCHIVED" });
    expect(screen.getByRole("button", { name: "Delete permanently" })).toBeInTheDocument();
  });

  it("delete requires exact title", async () => {
    const { user, unmount } = setup({ status: "ARCHIVED" });
    await user.click(screen.getByRole("button", { name: "Delete permanently" }));
    const dialog = screen.getByRole("dialog", { name: 'Delete "The Silent Signal" permanently?' });
    expect(dialog).toHaveTextContent("This removes the book, its chapters and uploaded files. This can't be undone.");
    const confirm = within(dialog).getByRole("button", { name: "Delete permanently" });
    const box = within(dialog).getByRole("textbox");
    for (const wrong of ["the silent signal", "The Silent Signal ", " "]) {
      await user.clear(box);
      await user.type(box, wrong);
      expect(confirm).toBeDisabled();
    }
    await user.clear(box);
    await user.type(box, "The Silent Signal");
    await user.click(confirm);
    await waitFor(() => expect(h.replace).toHaveBeenCalledExactlyOnceWith("/admin/books"));
    expect(writes).toEqual(["DELETE"]);
    expect(h.toast).toHaveBeenCalledExactlyOnceWith("Book deleted.");
    for (const key of PUBLIC) expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(qk.books.detail("the-silent-signal"))).toBeUndefined();
    unmount();
    expect(qc.getQueryState(qk.admin.books.detail("b1"))).toBeUndefined();
    expect(detailReads).toBe(1); // the check before the delete; the deleted book is never asked for again
  });

  it("NOT_ARCHIVED keeps the book and says why", async () => {
    const { user } = setup({ status: "ARCHIVED" });
    server.use(
      http.delete(`${API}/admin/books/b1`, () => fail(409, "Only archived books can be deleted", "NOT_ARCHIVED")),
    );
    await user.click(screen.getByRole("button", { name: "Delete permanently" }));
    await user.type(screen.getByRole("dialog").querySelector("input")!, "The Silent Signal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only archived books can be deleted");
    expect(h.replace).not.toHaveBeenCalled();
    expect(qc.getQueryState(qk.home)?.isInvalidated).toBe(false);
  });
});

describe("a book that changed elsewhere", () => {
  const changedTo = (status: BookStatus) =>
    server.use(http.get(`${API}/admin/books/b1`, () => ok({ book: { ...adminBookFixture, status } })));
  const STALE = "This book's status changed. Check it and try again.";

  it("is not archived", async () => {
    const { user } = setup({ status: "PENDING" });
    changedTo("PUBLISHED");
    await user.click(screen.getByRole("button", { name: "Archive book" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Archive book" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledExactlyOnceWith(STALE));
    expect(writes).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Published")).toBeInTheDocument();
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("is not deleted when someone restored it", async () => {
    const { user } = setup({ status: "ARCHIVED" });
    changedTo("DRAFT");
    await user.click(screen.getByRole("button", { name: "Delete permanently" }));
    await user.type(screen.getByRole("dialog").querySelector("input")!, "The Silent Signal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledExactlyOnceWith(STALE));
    expect(writes).toEqual([]);
    expect(h.replace).not.toHaveBeenCalled();
    expect(await screen.findByText("Draft")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["the check", "the delete"])("counts as deleted when %s finds no book", async (where) => {
    const { user } = setup({ status: "ARCHIVED" });
    const gone = () => fail(404, "Book not found", "BOOK_NOT_FOUND");
    server.use(where === "the check" ? http.get(`${API}/admin/books/b1`, gone) : http.delete(`${API}/admin/books/b1`, gone));
    await user.click(screen.getByRole("button", { name: "Delete permanently" }));
    await user.type(screen.getByRole("dialog").querySelector("input")!, "The Silent Signal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(h.replace).toHaveBeenCalledExactlyOnceWith("/admin/books"));
    expect(h.toast).toHaveBeenCalledExactlyOnceWith("Book deleted.");
    expect(qc.getQueryState(qk.home)?.isInvalidated).toBe(true);
  });

  it("a delete that finishes after the page was left does not navigate, and forgets the book", async () => {
    const { user, unmount } = setup({ status: "ARCHIVED" });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let asked = false;
    server.use(
      http.delete(`${API}/admin/books/b1`, async () => {
        asked = true;
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await user.click(screen.getByRole("button", { name: "Delete permanently" }));
    await user.type(screen.getByRole("dialog").querySelector("input")!, "The Silent Signal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(asked).toBe(true));
    unmount();
    release();
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith("Book deleted."));
    expect(h.replace).not.toHaveBeenCalled();
    expect(qc.getQueryState(qk.admin.books.detail("b1"))).toBeUndefined();
  });
});

describe("overlapping writes", () => {
  it("a publish answered before a rename, but received after it, does not bring the old title back", async () => {
    const { user } = setup();
    let published = false;
    const renamed = adminBookFixture.chapters.map((c) => (c.id === "c1" ? { ...c, title: "Overture" } : c));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.post(`${API}/admin/books/b1/status`, async () => {
        published = true;
        await gate;
        return ok({ book: { ...adminBookFixture, status: "PUBLISHED" } }); // read before the rename
      }),
      http.patch(`${API}/admin/books/b1/chapters/c1`, () => ok({ chapter: renamed[0] })),
      http.get(`${API}/admin/books/b1`, () =>
        ok({ book: published ? { ...adminBookFixture, status: "PUBLISHED", chapters: renamed } : adminBookFixture }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(published).toBe(true));
    await user.click(screen.getByRole("button", { name: "Options for Static" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const editor = await screen.findByDisplayValue("Static");
    await user.clear(editor);
    await user.type(editor, "Overture{Enter}");
    await screen.findByRole("button", { name: "Options for Overture" });
    release();
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith("Book published."));
    await waitFor(() => expect(screen.getByRole("button", { name: "Options for Overture" })).toBeInTheDocument());
    await waitFor(() => expect(qc.isFetching()).toBe(0));
    expect(screen.getByRole("button", { name: "Options for Overture" })).toBeInTheDocument();
  });
});

describe("header and layout", () => {
  it("header meta", () => {
    const { unmount } = setup({ source: "LIBRIVOX", sourceExternalId: "4711", status: "PUBLISHED" });
    expect(screen.getByRole("heading", { level: 1, name: "The Silent Signal" })).toBeInTheDocument();
    expect(screen.getByText("Added by Super Admin · Imported from LibriVox #4711")).toBeInTheDocument();
    const site = screen.getByRole("link", { name: "View on site" });
    expect(site).toHaveAttribute("href", "/books/the-silent-signal");
    expect(site).toHaveAttribute("target", "_blank");
    unmount();
    setup();
    expect(screen.getByText("Added by Super Admin")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View on site" })).toBeNull();
  });

  it("the cards come in the phone's order", () => {
    setup();
    const names = screen.getAllByRole("region").map((r) => within(r).getAllByRole("heading")[0]!.textContent);
    expect(names.filter((n) => n !== "Chapters")).toEqual(["Status", "Cover", "Details", "Danger zone"]);
  });

  it("a moderator reviews: read-only details and Publish, nothing else", () => {
    setup({}, holder("book:publish", "review:delete:any", "user:read"), "u2");
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    expect(screen.getByLabelText("Title")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Upload cover" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Danger zone" })).toBeNull();
  });
});
