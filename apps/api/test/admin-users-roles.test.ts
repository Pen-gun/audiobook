import { PERMISSIONS } from "@audiobook/shared";
import { prisma } from "#src/lib/prisma-helper";
import { createBook, createUser } from "./helpers/factories";
import { resetDb } from "./helpers/db";
import { request } from "./helpers/request";

beforeEach(resetDb);

const roleId = async (key: string) => (await prisma.role.findUniqueOrThrow({ where: { key } })).id;

describe("admin users", () => {
  it("moderator can list users but not set roles", async () => {
    const mod = await createUser({ roles: ["moderator"] });
    const target = await createUser();
    const list = await request("/api/admin/users", { cookie: mod.cookie });
    expect(list.status).toBe(200);
    expect(list.body.data.items.length).toBe(2);
    const one = await request(`/api/admin/users/${target.user.id}`, { cookie: mod.cookie });
    expect(one.status).toBe(200);
    expect(one.body.data.user.id).toBe(target.user.id);
    const put = await request(`/api/admin/users/${target.user.id}/roles`, {
      method: "PUT",
      cookie: mod.cookie,
      json: { roleIds: [await roleId("author")] },
    });
    expect(put.status).toBe(403);
  });

  it("filters by q and returns roles", async () => {
    const admin = await createUser({ superAdmin: true });
    const t = await createUser({ email: "needle-find@example.test", roles: ["author"] });
    const res = await request("/api/admin/users?q=NEEDLE", { cookie: admin.cookie });
    expect(res.body.data.items.map((u: any) => u.id)).toEqual([t.user.id]);
    expect(res.body.data.items[0].roles.map((r: any) => r.key)).toEqual(["author", "listener"]);
  });

  it("super admin assigns author and permissions update", async () => {
    const admin = await createUser({ superAdmin: true });
    const target = await createUser();
    const res = await request(`/api/admin/users/${target.user.id}/roles`, {
      method: "PUT",
      cookie: admin.cookie,
      json: { roleIds: [await roleId("author")] },
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.roles.map((r: any) => r.key)).toEqual(["author"]);
    const perms = await request("/api/me/permissions", { cookie: target.cookie });
    expect(perms.body.data.permissions).toContain("book:create");
  });

  it("unknown role id -> 400, unknown user -> 404", async () => {
    const admin = await createUser({ superAdmin: true });
    const target = await createUser();
    const bad = await request(`/api/admin/users/${target.user.id}/roles`, {
      method: "PUT",
      cookie: admin.cookie,
      json: { roleIds: ["nope"] },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("UNKNOWN_ROLE");
    const missing = await request("/api/admin/users/nope/roles", {
      method: "PUT",
      cookie: admin.cookie,
      json: { roleIds: [] },
    });
    expect(missing.status).toBe(404);
  });

  it("cannot ban self or a super admin", async () => {
    const admin = await createUser({ superAdmin: true });
    const roleId2 = await prisma.role.create({ data: { key: "banner", name: "Banner" } });
    const perm = await prisma.permission.findUniqueOrThrow({ where: { key: "user:ban" } });
    await prisma.rolePermission.create({ data: { roleId: roleId2.id, permissionId: perm.id } });
    const banner = await createUser();
    await prisma.userRole.create({ data: { userId: banner.user.id, roleId: roleId2.id } });

    const self = await request(`/api/admin/users/${banner.user.id}/ban`, { method: "POST", cookie: banner.cookie });
    expect(self.status).toBe(403);
    expect(self.body.code).toBe("CANNOT_BAN");
    const sa = await request(`/api/admin/users/${admin.user.id}/ban`, { method: "POST", cookie: banner.cookie });
    expect(sa.status).toBe(403);
    expect(sa.body.code).toBe("CANNOT_BAN");
    const missing = await request("/api/admin/users/nope/ban", { method: "POST", cookie: banner.cookie });
    expect(missing.status).toBe(404);
  });

  it("re-ban keeps the original bannedAt and still returns 200", async () => {
    const mod = await createUser({ superAdmin: true });
    const target = await createUser();
    const first = await request(`/api/admin/users/${target.user.id}/ban`, { method: "POST", cookie: mod.cookie });
    expect(first.status).toBe(200);
    const original = first.body.data.user.bannedAt;
    await new Promise((r) => setTimeout(r, 20));
    const again = await request(`/api/admin/users/${target.user.id}/ban`, { method: "POST", cookie: mod.cookie });
    expect(again.status).toBe(200);
    expect(again.body.data.user.bannedAt).toBe(original);
  });

  it("ban kills sessions; unban restores after fresh sign-in", async () => {
    const mod = await createUser({ roles: ["moderator"], superAdmin: true });
    const target = await createUser();
    const ban = await request(`/api/admin/users/${target.user.id}/ban`, { method: "POST", cookie: mod.cookie });
    expect(ban.status).toBe(200);
    expect(ban.body.data.user.bannedAt).toBeTruthy();
    expect(await prisma.session.count({ where: { userId: target.user.id } })).toBe(0);
    const me = await request("/api/me", { cookie: target.cookie });
    expect([401, 403]).toContain(me.status);

    const unban = await request(`/api/admin/users/${target.user.id}/unban`, { method: "POST", cookie: mod.cookie });
    expect(unban.status).toBe(200);
    expect(unban.body.data.user.bannedAt).toBeNull();
    const signIn = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: target.user.email, password: "correct-password-1" },
    });
    expect(signIn.status).toBe(200);
    const cookie = signIn.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect((await request("/api/me", { cookie })).status).toBe(200);
  });
});

describe("granting permissions", () => {
  /** Someone with a role of just these permissions. */
  async function createHolder(keys: string[]) {
    const holder = await createUser();
    const role = await prisma.role.create({
      data: {
        key: "holder",
        name: "Holder",
        permissions: { create: keys.map((key) => ({ permission: { connect: { key } } })) },
        users: { create: { userId: holder.user.id } },
      },
    });
    return { ...holder, roleId: role.id };
  }
  const patchRole = (id: string, cookie: string, permissionKeys: string[]) =>
    request(`/api/admin/roles/${id}`, { method: "PATCH", cookie, json: { permissionKeys } });
  const putRoles = (userId: string, cookie: string, roleIds: string[]) =>
    request(`/api/admin/users/${userId}/roles`, { method: "PUT", cookie, json: { roleIds } });

  it("role:manage does not let someone give their own role more", async () => {
    const manager = await createHolder(["role:manage"]);
    const res = await patchRole(manager.roleId, manager.cookie, ["role:manage", "user:ban"]);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("CANNOT_GRANT");
    const perms = await request("/api/me/permissions", { cookie: manager.cookie });
    expect(perms.body.data.permissions).toEqual(["role:manage"]);
  });

  it("a new role takes only permissions its creator has", async () => {
    const manager = await createHolder(["role:manage", "user:read"]);
    const create = (name: string, permissionKeys: string[]) =>
      request("/api/admin/roles", { method: "POST", cookie: manager.cookie, json: { name, permissionKeys } });
    const refused = await create("Too much", ["user:read", "book:publish"]);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe("CANNOT_GRANT");
    expect(await prisma.role.count({ where: { name: "Too much" } })).toBe(0);
    expect((await create("Fine", ["user:read"])).status).toBe(201);
  });

  it("a role keeps permissions the editor lacks, and can lose them", async () => {
    const manager = await createHolder(["role:manage", "user:ban"]);
    const id = await roleId("moderator");
    const kept = await patchRole(id, manager.cookie, ["book:publish", "review:delete:any", "user:read", "user:ban"]);
    expect(kept.status).toBe(200);
    expect((await patchRole(id, manager.cookie, ["user:ban"])).status).toBe(200);
    expect((await patchRole(id, manager.cookie, ["user:ban", "book:publish"])).status).toBe(403);
  });

  it("role:manage does not let someone take a stronger role, or give one away", async () => {
    const manager = await createHolder(["role:manage"]);
    const other = await createUser();
    const moderator = await roleId("moderator");
    for (const id of [manager.user.id, other.user.id]) {
      const res = await putRoles(id, manager.cookie, [manager.roleId, moderator]);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("CANNOT_GRANT");
    }
    expect(await prisma.userRole.count({ where: { roleId: moderator } })).toBe(0);
    expect((await putRoles(other.user.id, manager.cookie, [manager.roleId])).status).toBe(200);
  });

  it("a stronger role the user already has can stay or go", async () => {
    const manager = await createHolder(["role:manage"]);
    const mod = await createUser({ roles: ["moderator"] });
    const [moderator, listener] = [await roleId("moderator"), await roleId("listener")];
    expect((await putRoles(mod.user.id, manager.cookie, [moderator])).status).toBe(200);
    expect((await putRoles(mod.user.id, manager.cookie, [listener])).status).toBe(200);
    expect((await putRoles(mod.user.id, manager.cookie, [moderator])).status).toBe(403);
  });

  it("the built-in role never gets role:manage, not even from a super admin", async () => {
    const admin = await createUser({ superAdmin: true });
    const res = await patchRole(await roleId("listener"), admin.cookie, ["role:manage"]);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("SYSTEM_ROLE");
  });
});

describe("book:create on its own", () => {
  it("opens and edits its own drafts, and only reads them once submitted", async () => {
    const role = await prisma.role.create({
      data: { key: "creator", name: "Creator", permissions: { create: { permission: { connect: { key: "book:create" } } } } },
    });
    const creator = await createUser();
    await prisma.userRole.create({ data: { userId: creator.user.id, roleId: role.id } });
    const { cookie } = creator;
    const other = await createBook({ status: "DRAFT" });

    const made = await request("/api/admin/books", {
      method: "POST",
      cookie,
      json: { title: "Mine", authorName: "Me", language: "en", genreIds: [], accessLevel: "FREE" },
    });
    expect(made.status).toBe(201);
    const url = `/api/admin/books/${made.body.data.book.id}`;
    const patch = (path: string) => request(path, { method: "PATCH", cookie, json: { title: "Edited" } });
    const setStatus = (status: string) => request(`${url}/status`, { method: "POST", cookie, json: { status } });

    const list = await request("/api/admin/books", { cookie });
    expect(list.body.data.items.map((b: any) => b.title)).toEqual(["Mine"]);
    expect((await request(url, { cookie })).status).toBe(200);
    expect((await patch(url)).status).toBe(200);
    expect((await request(`/api/admin/books/${other.id}`, { cookie })).status).toBe(403);
    expect((await patch(`/api/admin/books/${other.id}`)).status).toBe(403);

    expect((await setStatus("PUBLISHED")).status).toBe(403);
    expect((await setStatus("PENDING")).status).toBe(200);
    expect((await request(url, { cookie })).status).toBe(200);
    expect((await patch(url)).status).toBe(403);
    expect((await setStatus("DRAFT")).status).toBe(403);
  });
});

describe("admin roles", () => {
  it("GET /permissions returns every permission", async () => {
    const admin = await createUser({ superAdmin: true });
    const res = await request("/api/admin/permissions", { cookie: admin.cookie });
    expect(res.status).toBe(200);
    expect(res.body.data.permissions).toHaveLength(PERMISSIONS.length);
  });

  it("lists roles system first with userCount", async () => {
    const admin = await createUser({ superAdmin: true });
    await createUser({ roles: ["author"] });
    const res = await request("/api/admin/roles", { cookie: admin.cookie });
    expect(res.status).toBe(200);
    const roles = res.body.data.roles;
    expect(roles[0].key).toBe("listener");
    expect(roles[0].isSystem).toBe(true);
    expect(roles.find((r: any) => r.key === "author").userCount).toBe(1);
  });

  it("cannot delete or rename Listener, but can edit its permissions", async () => {
    const admin = await createUser({ superAdmin: true });
    const id = await roleId("listener");
    expect((await request(`/api/admin/roles/${id}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(409);
    const rename = await request(`/api/admin/roles/${id}`, { method: "PATCH", cookie: admin.cookie, json: { name: "Hearer" } });
    expect(rename.status).toBe(409);
    expect(rename.body.code).toBe("SYSTEM_ROLE");
    const perms = await request(`/api/admin/roles/${id}`, {
      method: "PATCH",
      cookie: admin.cookie,
      json: { name: "Listener", permissionKeys: ["book:create"] },
    });
    expect(perms.status).toBe(200);
    expect(perms.body.data.role.permissionKeys).toEqual(["book:create"]);
  });

  it("Editor role can be created, assigned, and edits any book", async () => {
    const admin = await createUser({ superAdmin: true });
    const created = await request("/api/admin/roles", {
      method: "POST",
      cookie: admin.cookie,
      json: { name: "Editor", permissionKeys: ["book:update:any"] },
    });
    expect(created.status).toBe(201);
    expect(created.body.data.role.key).toBe("editor");
    const dup = await request("/api/admin/roles", {
      method: "POST",
      cookie: admin.cookie,
      json: { name: "Editor", permissionKeys: [] },
    });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe("ROLE_EXISTS");

    const editor = await createUser();
    await request(`/api/admin/users/${editor.user.id}/roles`, {
      method: "PUT",
      cookie: admin.cookie,
      json: { roleIds: [created.body.data.role.id] },
    });
    const book = await createBook();
    const patch = await request(`/api/admin/books/${book.id}`, {
      method: "PATCH",
      cookie: editor.cookie,
      json: { title: "Edited" },
    });
    expect(patch.status).toBe(200);

    const del = await request(`/api/admin/roles/${created.body.data.role.id}`, { method: "DELETE", cookie: admin.cookie });
    expect(del.status).toBe(204);
    expect(await prisma.userRole.count({ where: { userId: editor.user.id } })).toBe(0);
    const gone = await request(`/api/admin/roles/${created.body.data.role.id}`, { method: "DELETE", cookie: admin.cookie });
    expect(gone.status).toBe(404);
  });
});
