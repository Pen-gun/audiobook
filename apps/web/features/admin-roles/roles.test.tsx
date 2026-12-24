import { PERMISSION_DESCRIPTIONS, PERMISSIONS, type AdminRole, type PermissionKey } from "@audiobook/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, type RequestHandler } from "msw";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionGate } from "@/features/admin/components/section-gate";
import { renderAdmin } from "@/test/admin";
import { API, fail, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { RolesView } from "./components/roles-view";
import { groupPermissions } from "./group-permissions";

const h = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: h.replace }), usePathname: () => "/admin/roles" }));

const catalogue = PERMISSIONS.map((key) => ({ key, description: PERMISSION_DESCRIPTIONS[key] }));
const listener: AdminRole = { id: "r1", key: "listener", name: "Listener", isSystem: true, permissionKeys: [], userCount: 12 };
const moderator: AdminRole = {
  id: "r2",
  key: "moderator",
  name: "Moderator",
  isSystem: false,
  permissionKeys: ["book:publish", "review:delete:any", "user:read"],
  userCount: 2,
};
const author: AdminRole = {
  id: "r3",
  key: "author",
  name: "Author",
  isSystem: false,
  permissionKeys: ["book:create"],
  userCount: 1,
};

type Options = Parameters<typeof renderAdmin>[1] & { roles?: AdminRole[]; handlers?: RequestHandler[] };

/** The roles page on a small in-memory API. `db` is the server's state; `sent` records the writes. */
function setup({ roles = [listener, author, moderator], handlers = [], ...options }: Options = {}) {
  const db = { roles };
  const sent: { method: string; id?: string; body?: { name?: string; permissionKeys?: PermissionKey[] } }[] = [];
  server.use(
    http.get(`${API}/admin/roles`, () => ok({ roles: db.roles })),
    http.get(`${API}/admin/permissions`, () => ok({ permissions: catalogue })),
    http.post(`${API}/admin/roles`, async ({ request }) => {
      const body = (await request.json()) as { name: string; permissionKeys: PermissionKey[] };
      sent.push({ method: "POST", body });
      const role: AdminRole = { id: "new-id", key: "x", isSystem: false, userCount: 0, ...body };
      db.roles = [...db.roles, role];
      return ok({ role }, 201);
    }),
    http.patch(`${API}/admin/roles/:id`, async ({ request, params }) => {
      const body = (await request.json()) as Partial<AdminRole>;
      sent.push({ method: "PATCH", id: String(params.id), body });
      db.roles = db.roles.map((r) => (r.id === params.id ? { ...r, ...body } : r));
      return ok({ role: db.roles.find((r) => r.id === params.id) });
    }),
    http.delete(`${API}/admin/roles/:id`, ({ params }) => {
      sent.push({ method: "DELETE", id: String(params.id) });
      db.roles = db.roles.filter((r) => r.id !== params.id);
      return new Response(null, { status: 204 });
    }),
  );
  server.use(...handlers);
  const view = renderAdmin(
    <>
      <SectionGate section="roles">
        <RolesView />
      </SectionGate>
      <Toaster />
    </>,
    options,
  );
  return { db, sent, ...view };
}

const item = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });

beforeEach(() => vi.clearAllMocks());
afterEach(() => toast.dismiss());

describe("groupPermissions", () => {
  it("puts every key in its group, in order, and keeps the ones it does not know", () => {
    const groups = groupPermissions([...catalogue, { key: "audit:read", description: "Read the audit log" }]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.key)])).toEqual([
      ["BOOKS", PERMISSIONS.filter((k) => k.startsWith("book:"))],
      ["GENRES", ["genre:manage"]],
      ["REVIEWS", ["review:delete:any"]],
      ["PEOPLE", ["user:read", "user:ban", "role:manage"]],
      ["OTHER", ["audit:read"]],
    ]);
  });

  it("omits empty groups", () => {
    expect(groupPermissions([{ key: "genre:manage", description: "x" }]).map((g) => g.label)).toEqual(["GENRES"]);
  });
});

describe("role list", () => {
  it("shows each role's counts, with singular forms", async () => {
    setup();
    expect(await item("Moderator")).toHaveTextContent("3 permissions · 2 people");
    expect(await item("Author")).toHaveTextContent("1 permission · 1 person");
    const system = await item("Listener");
    expect(system).toHaveTextContent("0 permissions · 12 people");
    expect(within(system).getByText("Built-in")).toBeInTheDocument();
    expect(within(await item("Moderator")).queryByText("Built-in")).not.toBeInTheDocument();
    expect(screen.getByText("Select a role to see what it can do.")).toBeInTheDocument();
  });

  it("opens the role in the URL", async () => {
    setup({ url: "?role=r2" });
    expect(await item("Moderator")).toHaveAttribute("aria-current", "true");
    expect(await screen.findByRole("region", { name: "Moderator" })).toBeInTheDocument();
  });

  it("puts the chosen role in the URL", async () => {
    const { updates } = setup();
    await userEvent.click(await item("Author"));
    expect(updates.at(-1)?.searchParams.get("role")).toBe("r3");
    expect(await screen.findByRole("region", { name: "Author" })).toBeInTheDocument();
  });

  it("a link to a deleted role selects nothing", async () => {
    setup({ url: "?role=gone" });
    await item("Moderator");
    expect(screen.getByText("Select a role to see what it can do.")).toBeInTheDocument();
    expect(document.querySelector("[aria-current]")).toBeNull();
  });

  it("offers a retry when the roles fail to load", async () => {
    setup({ handlers: [http.get(`${API}/admin/roles`, () => fail(400, "Bad"), { once: true })] });
    expect(await screen.findByText("We couldn't load roles.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await item("Moderator")).toBeInTheDocument();
  });
});
