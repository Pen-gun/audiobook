import { SEED_ROLES } from "@audiobook/shared";
import { Hono } from "hono";
import { canListen } from "#src/features/access-control/can-listen";
import { requirePermission } from "#src/features/access-control/middleware";
import { prisma } from "#src/lib/prisma-helper";
import { resetDb } from "./helpers/db";
import { createUser } from "./helpers/factories";
import { request } from "./helpers/request";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const seedKeys = (role: string) => SEED_ROLES.find((r) => r.key === role)!.permissions;

describe("/api/me", () => {
  it("rejects anonymous requests with 401", async () => {
    expect((await request("/api/me")).status).toBe(401);
  });

  it("returns the user and sorted roles", async () => {
    const { user, cookie } = await createUser({ roles: ["listener", "author"] });
    const res = await request("/api/me", { cookie });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: user.id, emailVerified: true, isSuperAdmin: false });
    expect(res.body.data.roles).toEqual([
      { key: "author", name: "Author" },
      { key: "listener", name: "Listener" },
    ]);
  });

  it("returns 403 BANNED for banned users", async () => {
    const { cookie } = await createUser({ banned: true });
    const res = await request("/api/me", { cookie });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("BANNED");
  });
});

describe("/api/me/permissions", () => {
  it("returns exactly the moderator keys", async () => {
    const { cookie } = await createUser({ roles: ["moderator"] });
    const res = await request("/api/me/permissions", { cookie });
    expect(res.body.data.isSuperAdmin).toBe(false);
    expect([...res.body.data.permissions].sort()).toEqual([...seedKeys("moderator")].sort());
  });

  it("returns the union of several roles", async () => {
    const { cookie } = await createUser({ roles: ["listener", "author"] });
    const res = await request("/api/me/permissions", { cookie });
    expect([...res.body.data.permissions].sort()).toEqual([...seedKeys("author")].sort());
  });

  it("flags the super admin", async () => {
    const { cookie } = await createUser({ superAdmin: true });
    const res = await request("/api/me/permissions", { cookie });
    expect(res.body.data.isSuperAdmin).toBe(true);
  });
});

describe("requirePermission", () => {
  const app = new Hono().get("/x", requirePermission("role:manage"), (c) => c.json({ ok: true }));
  const call = (cookie: string) => app.request("/x", { headers: { Cookie: cookie } });

  it("denies a listener and allows a super admin", async () => {
    const listener = await createUser({ roles: ["listener"] });
    const denied = await call(listener.cookie);
    expect(denied.status).toBe(403);
    expect(((await denied.json()) as { code: string }).code).toBe("FORBIDDEN");

    const admin = await createUser({ superAdmin: true });
    expect((await call(admin.cookie)).status).toBe(200);
  });
});

describe("canListen", () => {
  const free = { status: "PUBLISHED", accessLevel: "FREE" } as const;
  it.each([
    ["anonymous", null, free, { ok: false, code: "UNAUTHENTICATED" }],
    ["unverified", { emailVerified: false }, free, { ok: false, code: "EMAIL_NOT_VERIFIED" }],
    ["draft", { emailVerified: true }, { status: "DRAFT", accessLevel: "FREE" }, { ok: false, code: "BOOK_UNAVAILABLE" }],
    ["archived", { emailVerified: true }, { status: "ARCHIVED", accessLevel: "FREE" }, { ok: false, code: "BOOK_UNAVAILABLE" }],
    ["premium", { emailVerified: true }, { status: "PUBLISHED", accessLevel: "PREMIUM" }, { ok: false, code: "PREMIUM_REQUIRED" }],
    ["free", { emailVerified: true }, free, { ok: true }],
  ] as const)("%s", (_n, user, book, expected) => {
    expect(canListen(user as any, book as any)).toEqual(expected);
  });
});
