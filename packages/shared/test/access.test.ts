import {
  PERMISSIONS,
  SEED_ROLES,
  canOnResource,
  hasAnyPermission,
  hasPermission,
  type PermissionKey,
} from "../src/index.js";

const ctx = (perms: PermissionKey[], isSuperAdmin = false) => ({
  userId: "u1",
  isSuperAdmin,
  permissions: new Set(perms),
});

it("super admin passes everything", () => {
  expect(hasPermission(ctx([], true), "role:manage")).toBe(true);
  expect(canOnResource(ctx([], true), "book:update", "other")).toBe(true);
});
it("own scope only matches owner", () => {
  expect(canOnResource(ctx(["book:update:own"]), "book:update", "u1")).toBe(true);
  expect(canOnResource(ctx(["book:update:own"]), "book:update", "u2")).toBe(false);
});
it("any scope matches everyone", () => {
  expect(canOnResource(ctx(["book:update:any"]), "book:update", "u2")).toBe(true);
});
it("no permission denies", () => {
  expect(hasPermission(ctx([]), "book:create")).toBe(false);
  expect(canOnResource(ctx(["book:delete:own"]), "book:update", "u1")).toBe(false);
});
it("hasAnyPermission matches any listed key", () => {
  expect(hasAnyPermission(ctx(["user:read"]), ["user:ban", "user:read"])).toBe(true);
  expect(hasAnyPermission(ctx(["user:read"]), ["user:ban"])).toBe(false);
  expect(hasAnyPermission(ctx([], true), ["user:ban"])).toBe(true);
});
it("permission keys are unique and match resource:action[:scope]", () => {
  expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  for (const k of PERMISSIONS) expect(k).toMatch(/^[a-z]+:[a-z]+(:(own|any))?$/);
});
it("listener seed role is system and every seed permission exists", () => {
  const byKey = Object.fromEntries(SEED_ROLES.map((r) => [r.key, r]));
  expect(byKey.listener?.isSystem).toBe(true);
  expect(byKey.listener?.permissions).toEqual([]);
  expect(byKey.moderator?.permissions).toEqual(["book:publish", "review:delete:any", "user:read"]);
  expect(byKey.author?.permissions).toEqual(["book:create", "book:update:own", "book:delete:own"]);
  const all = new Set<string>(PERMISSIONS);
  for (const role of SEED_ROLES) for (const p of role.permissions) expect(all.has(p)).toBe(true);
});
