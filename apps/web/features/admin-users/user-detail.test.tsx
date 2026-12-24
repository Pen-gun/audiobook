import type { AdminRole, AdminUser, Me, Permissions } from "@audiobook/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type RequestHandler } from "msw";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionGate } from "@/features/admin/components/section-gate";
import { ApiError } from "@/lib/api-error";
import { qk } from "@/lib/query-keys";
import { adminMe, renderAdmin, userFixture } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { UserDetail } from "./components/user-detail";

const h = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), requireSection: vi.fn(), serverFetchApi: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: h.replace, refresh: h.refresh }),
  usePathname: () => "/admin/users/u1",
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/admin/server/require-section", () => ({ requireSection: h.requireSection }));
vi.mock("@/lib/server/fetch-api", () => ({ serverFetchApi: h.serverFetchApi }));

import Page from "@/app/(admin)/admin/users/[id]/page";

const role = (id: string, name: string, isSystem = false): AdminRole => ({
  id,
  key: name.toLowerCase(),
  name,
  isSystem,
  permissionKeys: [],
  userCount: 1,
});
const roles = [role("r1", "Listener", true), role("r2", "Moderator"), role("r3", "Author")];
const reader: Permissions = { isSuperAdmin: false, permissions: ["user:read"] };
const listener = { id: "r1", key: "listener", name: "Listener" };
const moderator = { id: "r2", key: "moderator", name: "Moderator" };

type Options = { user?: AdminUser; me?: Me; permissions?: Permissions; roleList?: AdminRole[]; handlers?: RequestHandler[] };

/**
 * The detail view on a small in-memory API. `db` is the server's state; `sent` records the writes; `handlers`
 * answer instead of it from the first request on.
 */
function setup({ user = userFixture, me, permissions, roleList = roles, handlers = [] }: Options = {}) {
  const db = { user, roles: roleList };
  const sent: { path: string; body?: unknown }[] = [];
  const reads = { user: 0, roles: 0 };
  server.use(
    http.get(`${API}/admin/users/u1`, () => {
      reads.user += 1;
      return ok({ user: db.user });
    }),
    http.get(`${API}/admin/roles`, () => {
      reads.roles += 1;
      return ok({ roles: db.roles });
    }),
    http.put(`${API}/admin/users/u1/roles`, async ({ request }) => {
      const body = (await request.json()) as { roleIds: string[] };
      sent.push({ path: "roles", body });
      db.user = {
        ...db.user,
        roles: db.roles.filter((r) => body.roleIds.includes(r.id)).map(({ id, key, name }) => ({ id, key, name })),
      };
      return ok({ user: db.user });
    }),
    http.post(`${API}/admin/users/u1/ban`, () => {
      sent.push({ path: "ban" });
      db.user = { ...db.user, bannedAt: db.user.bannedAt ?? "2026-12-24T09:00:00.000Z" };
      return ok({ user: db.user });
    }),
    http.post(`${API}/admin/users/u1/unban`, () => {
      sent.push({ path: "unban" });
      db.user = { ...db.user, bannedAt: null };
      return ok({ user: db.user });
    }),
  );
  server.use(...handlers);
  const view = renderAdmin(
    <SectionGate section="users">
      <UserDetail id="u1" />
      <Toaster />
    </SectionGate>,
    { me, permissions },
  );
  return { db, sent, reads, ...view };
}

const box = (name: string) => screen.getByRole("checkbox", { name });
const save = () => screen.getByRole("button", { name: "Save roles" });

beforeEach(() => vi.clearAllMocks());
afterEach(() => toast.dismiss());

describe("user header", () => {
  it("shows who it is, their status and dates", async () => {
    setup({ user: { ...userFixture, emailVerified: false, bannedAt: "2026-12-20T00:00:00.000Z" } });
    expect(await screen.findByRole("heading", { level: 1, name: "Ada Listener" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByText("listener@e2e.test · Joined 12 Dec 2026 · Banned 20 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Banned")).toBeInTheDocument();
    expect(screen.getByText("Email not verified")).toBeInTheDocument();
  });

  it("shows not found when the user is gone", async () => {
    setup({ handlers: [http.get(`${API}/admin/users/u1`, () => fail(404, "User not found", "USER_NOT_FOUND"))] });
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    setup({ handlers: [http.get(`${API}/admin/users/u1`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load this user.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Ada Listener" })).toBeInTheDocument();
  });
});

describe("roles card", () => {
  it("is a read-only list without role:manage, and never asks for the roles", async () => {
    const { reads } = setup({ permissions: reader });
    const card = await screen.findByRole("region", { name: "Roles" });
    expect(within(card).getByText("Listener")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save roles" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Access" })).not.toBeInTheDocument();
    expect(reads.roles).toBe(0);
  });

  it("saves only after a change, and shows the server's answer", async () => {
    const { sent, qc } = setup();
    expect(await screen.findByRole("checkbox", { name: "Listener" })).toBeChecked();
    expect(screen.getByText("Built-in")).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await userEvent.click(box("Moderator"));
    expect(save()).toBeEnabled();
    await userEvent.click(box("Moderator"));
    expect(save()).toBeDisabled();
    await userEvent.click(box("Moderator"));
    await userEvent.click(save());
    expect(await screen.findByText("Roles updated.")).toBeInTheDocument();
    expect(sent).toEqual([{ path: "roles", body: { roleIds: ["r1", "r2"] } }]);
    expect(box("Moderator")).toBeChecked();
    expect(save()).toBeDisabled();
    expect(qc.getQueryData<AdminUser>(qk.admin.users.detail("u1"))?.roles).toEqual([listener, moderator]);
  });

  it("can remove every role", async () => {
    const { sent } = setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Listener" }));
    await userEvent.click(save());
    await screen.findByText("Roles updated.");
    expect(sent).toEqual([{ path: "roles", body: { roleIds: [] } }]);
    expect(box("Listener")).not.toBeChecked();
  });

  it("does not give back a role that was removed elsewhere since the page loaded", async () => {
    const { db, sent } = setup({ user: { ...userFixture, roles: [listener, moderator] } });
    await userEvent.click(await screen.findByRole("checkbox", { name: "Author" }));
    db.user = { ...db.user, roles: [listener] }; // another admin took Moderator away
    await userEvent.click(save());
    await screen.findByText("Roles updated.");
    expect(sent).toEqual([{ path: "roles", body: { roleIds: ["r1", "r3"] } }]);
    expect(box("Moderator")).not.toBeChecked();
  });

  it("keeps unsaved changes when the user is refetched, over the latest roles", async () => {
    const { db, qc } = setup();
    await screen.findByRole("checkbox", { name: "Listener" });
    const refetch = () => act(() => qc.invalidateQueries({ queryKey: qk.admin.users.detail("u1") }));
    db.user = { ...userFixture, roles: [listener, { id: "r3", key: "author", name: "Author" }] };
    await refetch();
    await waitFor(() => expect(box("Author")).toBeChecked());
    await userEvent.click(box("Moderator"));
    db.user = { ...userFixture, roles: [] };
    await refetch();
    await waitFor(() => expect(qc.getQueryData<AdminUser>(qk.admin.users.detail("u1"))?.roles).toEqual([]));
    await waitFor(() => expect(box("Listener")).not.toBeChecked());
    expect(box("Moderator")).toBeChecked();
    expect(box("Author")).not.toBeChecked();
  });

  it("a refetch that started before the save cannot bring the old roles back", async () => {
    const { qc } = setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Moderator" }));
    server.use(
      http.get(`${API}/admin/users/u1`, async () => {
        await delay(150);
        return ok({ user: userFixture });
      }),
    );
    void qc.invalidateQueries({ queryKey: qk.admin.users.detail("u1") });
    await userEvent.click(save());
    await screen.findByText("Roles updated.");
    await act(() => new Promise((r) => setTimeout(r, 250)));
    expect(box("Moderator")).toBeChecked();
  });

  it("shows a role the user has that the role list does not know, and keeps it when saving", async () => {
    const { sent } = setup({ user: { ...userFixture, roles: [listener, { id: "r9", key: "new", name: "Brand new" }] } });
    expect(await screen.findByRole("checkbox", { name: "Brand new" })).toBeChecked();
    await userEvent.click(box("Author"));
    await userEvent.click(save());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toEqual({ roleIds: ["r1", "r9", "r3"] });
  });

  it("refetches own permissions after editing self, and leaves when access is gone", async () => {
    const me: Me = { ...adminMe, user: { ...adminMe.user, id: "u1" } };
    const permissions: Permissions = { isSuperAdmin: false, permissions: ["user:read", "role:manage"] };
    const { access, calls } = setup({ me, permissions, user: { ...userFixture, roles: [listener, moderator] } });
    await userEvent.click(await screen.findByRole("checkbox", { name: "Moderator" }));
    access.permissions = { isSuperAdmin: false, permissions: [] };
    await userEvent.click(save());
    await waitFor(() => expect(calls.permissions).toBeGreaterThan(0));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/"));
    expect(screen.queryByText("We couldn't load roles.")).not.toBeInTheDocument();
  });

  it("offers only roles whose permissions the caller has", async () => {
    setup({
      permissions: { isSuperAdmin: false, permissions: ["user:read", "role:manage"] },
      user: { ...userFixture, roles: [listener] },
      roleList: roles.map((r) => ({ ...r, permissionKeys: r.id === "r2" ? ["user:ban" as const] : ["user:read" as const] })),
    });
    expect(await screen.findByText("You can only give roles whose permissions you have yourself.")).toBeInTheDocument();
    expect(box("Moderator")).toBeDisabled();
    expect(box("Author")).toBeEnabled();
    expect(box("Listener")).toBeEnabled();
  });

  it("asks before you remove the role that lets you manage roles", async () => {
    const me: Me = { ...adminMe, user: { ...adminMe.user, id: "u1" } };
    const { sent } = setup({
      me,
      user: { ...userFixture, roles: [listener, moderator] },
      roleList: roles.map((r) => (r.id === "r2" ? { ...r, permissionKeys: ["role:manage"] } : r)),
    });
    await userEvent.click(await screen.findByRole("checkbox", { name: "Author" }));
    await userEvent.click(box("Moderator"));
    await userEvent.click(save());
    const dialog = await screen.findByRole("dialog", { name: "Remove your own access to roles?" });
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(sent).toEqual([]);
    await userEvent.click(save());
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save roles" }));
    await screen.findByText("Roles updated.");
    expect(sent).toEqual([{ path: "roles", body: { roleIds: ["r1", "r3"] } }]);
  });

  it("does not ask when another of your roles still lets you manage roles, or for someone else", async () => {
    const managers = roles.map((r) => (r.isSystem ? r : { ...r, permissionKeys: ["role:manage" as const] }));
    const { sent } = setup({
      me: { ...adminMe, user: { ...adminMe.user, id: "u1" } },
      user: { ...userFixture, roles: [moderator, { id: "r3", key: "author", name: "Author" }] },
      roleList: managers,
    });
    await userEvent.click(await screen.findByRole("checkbox", { name: "Moderator" }));
    await userEvent.click(save());
    await screen.findByText("Roles updated.");
    expect(sent).toEqual([{ path: "roles", body: { roleIds: ["r3"] } }]);
  });

  it("does not refetch own permissions after editing someone else", async () => {
    const { calls } = setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Moderator" }));
    const before = calls.permissions;
    await userEvent.click(save());
    await screen.findByText("Roles updated.");
    expect(calls.permissions).toBe(before);
  });

  it("UNKNOWN_ROLE: says so, refetches the roles and does not send the missing role again", async () => {
    const { db, sent, reads } = setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Author" }));
    db.roles = roles.slice(0, 2);
    server.use(
      http.put(`${API}/admin/users/u1/roles`, () => fail(400, "One or more roles do not exist", "UNKNOWN_ROLE"), {
        once: true,
      }),
    );
    await userEvent.click(save());
    expect(await screen.findByText("That role no longer exists. Reload and try again.")).toBeInTheDocument();
    expect(screen.queryByText("One or more roles do not exist")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Author" })).not.toBeInTheDocument());
    expect(reads.roles).toBe(2);
    expect(save()).toBeDisabled();
    await userEvent.click(box("Moderator"));
    await userEvent.click(save());
    await waitFor(() => expect(sent.at(-1)?.body).toEqual({ roleIds: ["r1", "r2"] }));
  });

  it("a refused save keeps the choice and toasts once", async () => {
    setup();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Moderator" }));
    server.use(http.put(`${API}/admin/users/u1/roles`, () => fail(500, "Boom")));
    await userEvent.click(save());
    expect(await screen.findAllByText("Boom")).toHaveLength(1);
    expect(box("Moderator")).toBeChecked();
    expect(save()).toBeEnabled();
  });

  it("notes that super admins have every permission", async () => {
    setup({ user: { ...userFixture, isSuperAdmin: true } });
    expect(
      await screen.findByText("Super admins have every permission, whatever their roles."),
    ).toBeInTheDocument();
  });

  it("offers a retry when the roles fail to load", async () => {
    setup({ handlers: [http.get(`${API}/admin/roles`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load roles.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Author" })).toBeInTheDocument();
  });
});

describe("access card", () => {
  it("bans after confirming, then unbans", async () => {
    const { sent } = setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    const dialog = await screen.findByRole("dialog", { name: "Ban Ada Listener?" });
    expect(dialog).toHaveTextContent(
      "They'll be signed out now and can't sign in again until you unban them.",
    );
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Ban user" }));
    expect(await screen.findByText("Ada Listener is banned.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Ada Listener can't sign in.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Unban user" }));
    expect(await screen.findByText("Ada Listener can sign in again.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Ban user" })).toBeInTheDocument();
    expect(sent.map((s) => s.path)).toEqual(["ban", "unban"]);
  });

  it("cancelling bans nobody", async () => {
    const { sent } = setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(sent).toEqual([]);
  });

  it("shows the bannedAt the API returns when someone else had already banned them", async () => {
    const { db } = setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    db.user = { ...userFixture, bannedAt: "2026-12-01T00:00:00.000Z" };
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ban user" }));
    expect(await screen.findByText(/Banned 1 Dec 2026/)).toBeInTheDocument();
  });

  it("does not offer a ban for yourself", async () => {
    setup({ me: { ...adminMe, user: { ...adminMe.user, id: "u1" } } });
    expect(await screen.findByText("You can't ban yourself.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ban user" })).not.toBeInTheDocument();
  });

  it("does not offer a ban for a super admin", async () => {
    setup({ user: { ...userFixture, isSuperAdmin: true } });
    expect(await screen.findByText("Super admins can't be banned.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ban user" })).not.toBeInTheDocument();
  });

  it("CANNOT_BAN: toasts the API's message once, closes and rereads the user", async () => {
    const { db } = setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    server.use(http.post(`${API}/admin/users/u1/ban`, () => fail(403, "This user cannot be banned", "CANNOT_BAN")));
    db.user = { ...userFixture, isSuperAdmin: true };
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ban user" }));
    expect(await screen.findAllByText("This user cannot be banned")).toHaveLength(1);
    expect(await screen.findByText("Super admins can't be banned.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("a server error stays in the dialog and leaves the user active", async () => {
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    server.use(http.post(`${API}/admin/users/u1/ban`, () => fail(500, "Boom")));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Ban user" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Boom");
    expect(screen.getAllByText("Boom")).toHaveLength(1);
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("sends one unban for a double click", async () => {
    const { sent } = setup({ user: { ...userFixture, bannedAt: "2026-12-01T00:00:00.000Z" } });
    const button = await screen.findByRole("button", { name: "Unban user" });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByText("Ada Listener can sign in again.");
    expect(sent).toHaveLength(1);
  });

  it("writes nothing when the signed-in user changed meanwhile", async () => {
    const { qc } = setup();
    await userEvent.click(await screen.findByRole("button", { name: "Ban user" }));
    server.use(
      http.post(`${API}/admin/users/u1/ban`, async () => {
        await delay(100);
        return ok({ user: { ...userFixture, bannedAt: "2026-12-24T09:00:00.000Z" } });
      }),
    );
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ban user" }));
    server.use(http.get(`${API}/me`, () => fail(401, "Unauthorized")));
    act(() => void qc.setQueryData(qk.me, null));
    await act(() => new Promise((r) => setTimeout(r, 200)));
    // The API still answers "active" here, so a ban date could only come from the late response.
    expect(qc.getQueryData<AdminUser>(qk.admin.users.detail("u1"))?.bannedAt ?? null).toBeNull();
    expect(screen.queryByText("Ada Listener is banned.")).not.toBeInTheDocument();
  });
});

describe("/admin/users/[id] page", () => {
  const open = () => Page({ params: Promise.resolve({ id: "u1" }) });

  it("checks the section before it reads the user", async () => {
    h.requireSection.mockRejectedValueOnce(new Error("NOT_FOUND"));
    await expect(open()).rejects.toThrow("NOT_FOUND");
    expect(h.requireSection).toHaveBeenCalledWith("users");
    expect(h.serverFetchApi).not.toHaveBeenCalled();
  });

  it("404s for an unknown user", async () => {
    h.serverFetchApi.mockRejectedValueOnce(new ApiError("User not found", 404, "USER_NOT_FOUND"));
    await expect(open()).rejects.toThrow("NOT_FOUND");
  });

  it("renders the server's user, over an older one in the cache", async () => {
    const first = setup();
    await screen.findByRole("heading", { name: "Ada Listener" });
    first.unmount();
    h.serverFetchApi.mockResolvedValueOnce({ user: { ...userFixture, name: "Renamed" } });
    const page = await open();
    expect(h.serverFetchApi).toHaveBeenCalledWith("/api/admin/users/u1");
    first.db.user = { ...userFixture, name: "Renamed" };
    const { QueryClientProvider } = await import("@tanstack/react-query");
    render(<QueryClientProvider client={first.qc}>{page}</QueryClientProvider>);
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeInTheDocument();
  });

  it("still renders when the API fails, so the client can retry", async () => {
    h.serverFetchApi.mockRejectedValueOnce(new ApiError("Boom", 500));
    await expect(open()).resolves.toBeTruthy();
  });
});
