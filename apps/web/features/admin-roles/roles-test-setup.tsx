import { PERMISSION_DESCRIPTIONS, PERMISSIONS, type AdminRole, type PermissionKey } from "@audiobook/shared";
import { screen } from "@testing-library/react";
import { http, type RequestHandler } from "msw";
import { Toaster } from "sonner";
import { SectionGate } from "@/features/admin/components/section-gate";
import { renderAdmin } from "@/test/admin";
import { API, ok } from "@/test/msw/envelope";
import { server } from "@/test/msw/server";
import { RolesView } from "./components/roles-view";

// Shared by the roles tests. Each test file mocks next/navigation itself.

export const catalogue = PERMISSIONS.map((key) => ({ key, description: PERMISSION_DESCRIPTIONS[key] }));
export const listener: AdminRole = { id: "r1", key: "listener", name: "Listener", isSystem: true, permissionKeys: [], userCount: 12 };
export const moderator: AdminRole = {
  id: "r2",
  key: "moderator",
  name: "Moderator",
  isSystem: false,
  permissionKeys: ["book:publish", "review:delete:any", "user:read"],
  userCount: 2,
};
export const author: AdminRole = {
  id: "r3",
  key: "author",
  name: "Author",
  isSystem: false,
  permissionKeys: ["book:create"],
  userCount: 1,
};

export type Options = Parameters<typeof renderAdmin>[1] & { roles?: AdminRole[]; handlers?: RequestHandler[] };

/** The roles page on a small in-memory API. `db` is the server's state; `sent` records the writes. */
export function setup({ roles = [listener, author, moderator], handlers = [], ...options }: Options = {}) {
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

export const item = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });
