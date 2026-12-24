import type { PermissionKey } from "@audiobook/shared";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-error";
import { qk } from "@/lib/query-keys";
import { adminBookFixture } from "@/test/fixtures/admin-book";

const h = vi.hoisted(() => ({ requireSection: vi.fn(), serverFetchApi: vi.fn(), state: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/admin/server/require-section", () => ({ requireSection: h.requireSection }));
vi.mock("@/lib/server/fetch-api", () => ({ serverFetchApi: h.serverFetchApi }));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  HydrationBoundary: ({ state, children }: { state: unknown; children: ReactNode }) => {
    h.state(state);
    return children;
  },
}));
vi.mock("./components/book-editor", () => ({ BookEditor: ({ id }: { id: string }) => <p>editor {id}</p> }));
vi.mock("./components/details-card", () => ({ DetailsCard: ({ canOpen }: { canOpen: boolean }) => <p>{canOpen ? "details" : "details, not openable"}</p> }));

import EditBookPage from "@/app/(admin)/admin/books/[id]/page";
import NewBookPage from "@/app/(admin)/admin/books/new/page";

function as(isSuperAdmin: boolean, ...permissions: PermissionKey[]) {
  h.requireSection.mockResolvedValue({ me: { user: { id: "u1" } }, permissions: { isSuperAdmin, permissions } });
}
const edit = (id = "b1") => EditBookPage({ params: Promise.resolve({ id }) });

beforeEach(() => vi.clearAllMocks());

describe("/admin/books/new", () => {
  it("needs book:create, not just the section", async () => {
    as(false, "book:publish", "book:update:any");
    await expect(NewBookPage()).rejects.toThrow("NOT_FOUND");
    expect(h.requireSection).toHaveBeenCalledWith("books");
  });
  it.each([[true], [false, "book:create" as const]] as const)("renders for a creator %s %s", async (...who) => {
    as(...(who as unknown as [boolean, ...PermissionKey[]]));
    render(await NewBookPage());
    expect(screen.getByRole("heading", { name: "New book" })).toBeInTheDocument();
    expect(screen.getByText(who[0] ? "details" : "details, not openable")).toBeInTheDocument();
  });
});

describe("/admin/books/[id]", () => {
  it("checks the section first", async () => {
    h.requireSection.mockRejectedValue(new Error("NOT_FOUND"));
    await expect(edit()).rejects.toThrow("NOT_FOUND");
    expect(h.serverFetchApi).not.toHaveBeenCalled();
  });
  it.each([403, 404])("the API's %i is a 404", async (status) => {
    as(false, "book:update:own");
    h.serverFetchApi.mockRejectedValue(new ApiError("x", status));
    await expect(edit()).rejects.toThrow("NOT_FOUND");
  });
  it("hydrates the book", async () => {
    as(false, "book:publish");
    h.serverFetchApi.mockResolvedValue({ book: adminBookFixture });
    render(await edit("a/b"));
    expect(h.serverFetchApi).toHaveBeenCalledWith("/api/admin/books/a%2Fb");
    expect(h.state.mock.calls[0]![0]).toMatchObject({
      queries: [{ queryKey: qk.admin.books.detail("a/b"), state: { data: adminBookFixture } }],
    });
    expect(screen.getByText("editor a/b")).toBeInTheDocument();
  });
  it("an API outage leaves the fetch and its retry to the client", async () => {
    as(true);
    h.serverFetchApi.mockRejectedValue(new ApiError("x", 500));
    render(await edit());
    expect(h.state.mock.calls[0]![0]).toMatchObject({ queries: [] });
    expect(screen.getByText("editor b1")).toBeInTheDocument();
  });
});
