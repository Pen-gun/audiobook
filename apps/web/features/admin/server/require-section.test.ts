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

import { requireSection } from "./require-section";

const me = { user: { id: "1" } };
const signIn = (to: string) => `REDIRECT:/sign-in?returnTo=${encodeURIComponent(to)}`;

describe("requireSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerGet.mockReturnValue("/admin/users?page=2");
  });
  it("redirects signed-out users with returnTo from x-pathname", async () => {
    getServerMe.mockResolvedValue(null);
    await expect(requireSection("users")).rejects.toThrow(signIn("/admin/users?page=2"));
  });
  it("falls back to the section route when x-pathname is missing", async () => {
    headerGet.mockReturnValue(null);
    getServerMe.mockResolvedValue(null);
    await expect(requireSection("users")).rejects.toThrow(signIn("/admin/users"));
  });
  it("sanitises an unsafe x-pathname", async () => {
    headerGet.mockReturnValue("//evil.com");
    getServerMe.mockResolvedValue(null);
    await expect(requireSection("users")).rejects.toThrow(signIn("/admin/users"));
  });
  it("404s without permission", async () => {
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue({ isSuperAdmin: false, permissions: ["user:read"] });
    await expect(requireSection("roles")).rejects.toThrow("NOT_FOUND");
  });
  it("returns me and permissions when allowed", async () => {
    const permissions = { isSuperAdmin: false, permissions: ["user:read"] };
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue(permissions);
    await expect(requireSection("users")).resolves.toEqual({ me, permissions });
  });
  it("404s when permissions fetch fails", async () => {
    getServerMe.mockResolvedValue(me);
    getServerPermissions.mockResolvedValue(null);
    await expect(requireSection("users")).rejects.toThrow("NOT_FOUND");
  });
});
