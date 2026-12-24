import type { AdminBook, BookStatus, PermissionKey, Permissions } from "@audiobook/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { adminBookFixture } from "@/test/fixtures/admin-book";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";

const h = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: h.toast }));

import { bookAbilities } from "./abilities";
import { useAdminBook } from "./api/use-admin-book";
import { StatusCard } from "./components/status-card";
import { statusActions } from "./status-actions";

const holder = (...permissions: PermissionKey[]): Permissions => ({ isSuperAdmin: false, permissions });
const PROFILES = {
  "super admin": [{ isSuperAdmin: true, permissions: [] }, "u9"],
  "publisher only": [holder("book:publish"), "u9"],
  "editor of own": [holder("book:update:own", "book:delete:own"), "u1"],
  "author on another's book": [holder("book:create", "book:update:own", "book:delete:own"), "u2"],
} satisfies Record<string, [Permissions, string]>;
type Profile = keyof typeof PROFILES;

const PUBLISH = ["Publish", "PUBLISHED"];
const SUBMIT = ["Submit for review", "PENDING"];
const BACK = ["Back to draft", "DRAFT"];
const UNPUBLISH = ["Unpublish", "DRAFT"];
const RESTORE = ["Restore to draft", "DRAFT"];

/** The spec's status table, per profile. */
const TABLE: Record<BookStatus, Record<Profile, string[][]>> = {
  DRAFT: {
    "super admin": [PUBLISH],
    "publisher only": [PUBLISH],
    "editor of own": [SUBMIT],
    "author on another's book": [],
  },
  PENDING: {
    "super admin": [PUBLISH, BACK],
    "publisher only": [PUBLISH],
    "editor of own": [BACK],
    "author on another's book": [],
  },
  PUBLISHED: {
    "super admin": [UNPUBLISH],
    "publisher only": [UNPUBLISH],
    "editor of own": [UNPUBLISH],
    "author on another's book": [],
  },
  ARCHIVED: {
    "super admin": [RESTORE],
    "publisher only": [],
    "editor of own": [RESTORE],
    "author on another's book": [],
  },
};
const CASES = (Object.keys(TABLE) as BookStatus[]).flatMap((status) =>
  (Object.keys(PROFILES) as Profile[]).map((profile) => [status, profile] as const),
);

describe("statusActions", () => {
  it.each(CASES)("%s for %s", (status, profile) => {
    const book = { ...adminBookFixture, status };
    const [permissions, meId] = PROFILES[profile];
    const actions = statusActions(book, bookAbilities(permissions, meId, book));
    expect(actions.map((a) => [a.label, a.target])).toEqual(TABLE[status][profile]);
    expect(actions.every((a) => a.disabledReason === undefined)).toBe(true);
  });

  it.each(["DRAFT", "PENDING"] as const)("publish needs a chapter (%s)", (status) => {
    const book = { ...adminBookFixture, status, chapters: [] };
    const actions = statusActions(book, bookAbilities({ isSuperAdmin: true, permissions: [] }, "u1", book));
    expect(actions[0]).toMatchObject({ key: "publish", disabledReason: "Add at least one chapter to publish." });
    expect(actions.slice(1).every((a) => a.disabledReason === undefined)).toBe(true);
  });
});

describe("StatusCard", () => {
  let qc: QueryClient;
  let posts: unknown[];

  function Live({ permissions, meId }: { permissions: Permissions; meId: string }) {
    const { data } = useAdminBook("b1");
    return data ? <StatusCard book={data} abilities={bookAbilities(permissions, meId, data)} /> : null;
  }
  function setup(over: Partial<AdminBook> = {}, [permissions, meId]: [Permissions, string] = PROFILES["super admin"]) {
    let stored = { ...adminBookFixture, ...over };
    server.use(
      http.get(`${API}/admin/books/b1`, () => ok({ book: stored })),
      http.post(`${API}/admin/books/b1/status`, async ({ request }) => {
        const body = (await request.json()) as { status: BookStatus };
        posts.push(body);
        stored = { ...stored, ...body };
        return ok({ book: stored });
      }),
    );
    qc.setQueryData(qk.admin.books.detail("b1"), stored);
    render(
      <QueryClientProvider client={qc}>
        <Live permissions={permissions} meId={meId} />
      </QueryClientProvider>,
    );
    return userEvent.setup();
  }
  const invalidated = (key: readonly unknown[]) => qc.getQueryState(key)?.isInvalidated;

  beforeEach(() => {
    vi.clearAllMocks();
    posts = [];
    qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    for (const key of [qk.home, qk.books.detail("x"), qk.library.shelf("saved"), qk.admin.books.list({}), qk.genres(false)])
      qc.setQueryData(key, {});
  });

  it.each([
    ["DRAFT", "Only admins can see this book."],
    ["PENDING", "Waiting for a publisher to review it."],
    ["PUBLISHED", "Listeners can find and play this book."],
    ["ARCHIVED", "Hidden from listeners. Their progress and library entries stay but show as unavailable."],
  ] as const)("explains %s", (status, text) => {
    setup({ status });
    expect(within(screen.getByRole("region", { name: "Status" })).getByText(text)).toBeInTheDocument();
  });

  it("publish disabled with no chapters", () => {
    setup({ chapters: [] });
    const publish = screen.getByRole("button", { name: "Publish" });
    expect(publish).toBeDisabled();
    expect(publish).toHaveAccessibleDescription("Add at least one chapter to publish.");
  });

  it.each([
    ["DRAFT", "super admin", "Publish", "PUBLISHED", "Book published."],
    ["PUBLISHED", "publisher only", "Unpublish", "DRAFT", "Book unpublished."],
    ["DRAFT", "editor of own", "Submit for review", "PENDING", "Submitted for review."],
    ["PENDING", "editor of own", "Back to draft", "DRAFT", "Moved back to draft."],
    ["ARCHIVED", "editor of own", "Restore to draft", "DRAFT", "Book restored to draft."],
  ] as const)("%s, %s: %s", async (status, profile, label, target, message) => {
    const user = setup({ status }, PROFILES[profile]);
    await user.click(screen.getByRole("button", { name: label }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledExactlyOnceWith(message));
    expect(posts).toEqual([{ status: target }]);
    await waitFor(() => expect(screen.queryByRole("button", { name: label })).toBeNull());
    expect(document.body).not.toHaveFocus();
  });

  it("NO_CHAPTERS from api", async () => {
    const user = setup();
    server.use(
      http.post(`${API}/admin/books/b1/status`, () =>
        fail(400, "A book needs at least one chapter to be published", "NO_CHAPTERS"),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledExactlyOnceWith("Add at least one chapter before publishing."));
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("a refusal says so and leaves the status as it was", async () => {
    const user = setup({ status: "PUBLISHED" });
    server.use(http.post(`${API}/admin/books/b1/status`, () => fail(403, "Forbidden", "FORBIDDEN")));
    await user.click(screen.getByRole("button", { name: "Unpublish" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledExactlyOnceWith("Forbidden"));
    expect(screen.getByText("Published")).toBeInTheDocument();
    expect(invalidated(qk.home)).toBe(false);
  });

  it.each(["DRAFT", "PUBLISHED"] as const)("invalidates lists and home when published (%s before)", async (status) => {
    const user = setup({ status });
    await user.click(screen.getByRole("button", { name: status === "DRAFT" ? "Publish" : "Unpublish" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    for (const key of [qk.home, qk.books.detail("x"), qk.library.shelf("saved"), qk.genres(false), qk.admin.books.list({})])
      expect(invalidated(key)).toBe(true);
  });

  it("a change listeners never saw leaves the public caches alone", async () => {
    const user = setup({ status: "PENDING" });
    await user.click(screen.getByRole("button", { name: "Back to draft" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    expect(invalidated(qk.admin.books.list({}))).toBe(true);
    expect(invalidated(qk.home)).toBe(false);
    expect(invalidated(qk.books.detail("x"))).toBe(false);
  });

  it("a response after a sign-out is not cached for the next user", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let asked = false;
    const user = setup();
    qc.setQueryData(qk.me, { user: { id: "u1" }, roles: [] });
    server.use(
      http.post(`${API}/admin/books/b1/status`, async () => {
        asked = true;
        await gate;
        return ok({ book: { ...adminBookFixture, status: "PUBLISHED" } });
      }),
    );
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(asked).toBe(true));
    qc.setQueryData(qk.me, { user: { id: "u2" }, roles: [] });
    release();
    await waitFor(() => expect(qc.isMutating()).toBe(0));
    expect(qc.getQueryData<AdminBook>(qk.admin.books.detail("b1"))?.status).toBe("DRAFT");
  });

  it("a status changed elsewhere is shown, and nothing is sent", async () => {
    const user = setup();
    server.use(http.get(`${API}/admin/books/b1`, () => ok({ book: { ...adminBookFixture, status: "ARCHIVED" } })));
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledExactlyOnceWith("This book's status changed. Check it and try again."),
    );
    expect(posts).toEqual([]);
    expect(await screen.findByText("Archived")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore to draft" })).toBeEnabled();
    expect(invalidated(qk.admin.books.list({}))).toBe(true);
    expect(document.body).not.toHaveFocus();
  });

  it("nothing is sent for the next user after a sign-out during the check", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let asked = false;
    const user = setup();
    qc.setQueryData(qk.me, { user: { id: "u1" }, roles: [] });
    server.use(
      http.get(`${API}/admin/books/b1`, async () => {
        asked = true;
        await gate;
        return ok({ book: adminBookFixture });
      }),
    );
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(asked).toBe(true));
    qc.setQueryData(qk.me, { user: { id: "u2" }, roles: [] });
    release();
    await waitFor(() => expect(qc.isMutating()).toBe(0));
    expect(posts).toEqual([]);
  });

  it.each([
    [403, true],
    [500, false],
  ])("a %i reads the permissions again: %s", async (status, again) => {
    const user = setup();
    qc.setQueryData(qk.permissions, { isSuperAdmin: true, permissions: [] });
    server.use(http.post(`${API}/admin/books/b1/status`, () => fail(status, "x", "FORBIDDEN")));
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(invalidated(qk.permissions)).toBe(again);
  });
});
