import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const headerGet = vi.fn();
vi.mock("next/headers", () => ({ headers: async () => ({ get: headerGet }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
const getServerMe = vi.fn();
const getServerPermissions = vi.fn();
vi.mock("@/lib/server/session", () => ({
  getServerMe: () => getServerMe(),
  getServerPermissions: () => getServerPermissions(),
}));
vi.mock("./components/admin-shell", () => ({ AdminShell: () => null }));

import AdminLayout from "@/app/(admin)/admin/layout";
import AdminIndex from "@/app/(admin)/admin/page";

const me = { user: { id: "1", name: "A", email: "a@b.c", image: null }, roles: [] };

describe("admin layout guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerGet.mockReturnValue("/admin/books");
  });
  it("treats a getServerMe failure as signed out (redirect, not a 500)", async () => {
    getServerMe.mockResolvedValue(null);
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      `REDIRECT:/sign-in?returnTo=${encodeURIComponent("/admin/books")}`,
    );
  });
  it("404s a signed-in user with no admin permission", async () => {
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue({ isSuperAdmin: false, permissions: [] });
    await expect(AdminLayout({ children: null })).rejects.toThrow("NOT_FOUND");
  });
  it("404s when permissions cannot be fetched", async () => {
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue(null);
    await expect(AdminLayout({ children: null })).rejects.toThrow("NOT_FOUND");
  });
  it("renders for a moderator", async () => {
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue({ isSuperAdmin: false, permissions: ["book:publish"] });
    await expect(AdminLayout({ children: null })).resolves.toBeTruthy();
  });
});

describe("/admin index", () => {
  beforeEach(() => vi.clearAllMocks());
  it("redirects to the first allowed section", async () => {
    getServerPermissions.mockResolvedValue({ isSuperAdmin: false, permissions: ["user:read"] });
    await expect(AdminIndex()).rejects.toThrow("REDIRECT:/admin/users");
  });
  it("404s when none is allowed", async () => {
    getServerPermissions.mockResolvedValue({ isSuperAdmin: false, permissions: [] });
    await expect(AdminIndex()).rejects.toThrow("NOT_FOUND");
  });
});
