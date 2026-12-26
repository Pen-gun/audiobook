import { beforeEach, describe, expect, it } from "vitest";

import { auth } from "#src/lib/authHelper/auth";
import { clearOutbox, getOutbox } from "#src/lib/email";
import { prisma } from "#src/lib/prisma-helper";

import { resetDb } from "./helpers/db";
import { createUser } from "./helpers/factories";
import { request } from "./helpers/request";

const email = "new-listener@example.test";
const password = "correct-horse-battery-1";

async function signUp() {
  return request("/api/auth/sign-up/email", {
    method: "POST",
    json: { email, password, name: "New Listener" },
  });
}

describe("auth upgrade", () => {
  beforeEach(async () => {
    await resetDb();
    clearOutbox();
  });

  it("gives a new sign-up the listener role", async () => {
    const res = await signUp();
    expect(res.status).toBe(200);
    const roles = await prisma.userRole.findMany({
      where: { user: { email } },
      include: { role: true },
    });
    expect(roles.map((r) => r.role.key)).toEqual(["listener"]);
  });

  it("sends a verification email with a web link on sign-up", async () => {
    await signUp();
    const outbox = getOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.to).toBe(email);
    expect(outbox[0]?.html).toContain("http://localhost:3001/verify-email?token=");
  });

  it("sends a password reset email with a web link", async () => {
    await signUp();
    clearOutbox();
    const res = await request("/api/auth/request-password-reset", {
      method: "POST",
      json: { email, redirectTo: "http://localhost:3001/reset-password" },
    });
    expect(res.status).toBe(200);
    const outbox = getOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.html).toContain("http://localhost:3001/reset-password?token=");
  });

  it("ends every session of the user on a password reset, and no one else's", async () => {
    const other = await createUser();
    await signUp();
    const signIn = async (pw: string) =>
      request("/api/auth/sign-in/email", { method: "POST", json: { email, password: pw } });
    const cookieOf = (res: Awaited<ReturnType<typeof signIn>>) =>
      res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
    const first = cookieOf(await signIn(password));
    const second = cookieOf(await signIn(password));
    expect((await request("/api/me", { cookie: first })).status).toBe(200);
    expect((await request("/api/me", { cookie: second })).status).toBe(200);

    clearOutbox();
    await request("/api/auth/request-password-reset", {
      method: "POST",
      json: { email, redirectTo: "http://localhost:3001/reset-password" },
    });
    const token = /reset-password\?token=([^"&\s<]+)/.exec(getOutbox()[0]?.html ?? "")?.[1];
    expect(token).toBeTruthy();
    const newPassword = "another-horse-battery-2";
    const reset = await request("/api/auth/reset-password", {
      method: "POST",
      json: { newPassword, token: decodeURIComponent(token!) },
    });
    expect(reset.status).toBe(200);

    expect((await request("/api/me", { cookie: first })).status).toBe(401);
    expect((await request("/api/me", { cookie: second })).status).toBe(401);
    expect((await request("/api/me", { cookie: other.cookie })).status).toBe(200);
    expect((await signIn(password)).status).toBe(401);
    expect((await signIn(newPassword)).status).toBe(200);
  });

  it("answers sign-up the same for an existing email, and tells the owner by email", async () => {
    const fresh = await signUp();
    expect(fresh.status).toBe(200);
    expect(fresh.body.token).toBeNull();
    expect(fresh.headers.getSetCookie().some((c) => c.includes("session_token"))).toBe(false);
    clearOutbox();

    const dup = await request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password: "some-other-password-9", name: "Someone" },
    });
    expect(dup.status).toBe(200);
    expect(dup.body.token).toBeNull();
    expect(Object.keys(dup.body).sort()).toEqual(Object.keys(fresh.body).sort());
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    const outbox = getOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.to).toBe(email);
    expect(outbox[0]?.subject).toMatch(/tried to sign up/i);
  });

  it("verifying an email does not sign the browser into that account", async () => {
    const someone = await createUser();
    clearOutbox();
    await signUp();
    const token = /verify-email\?token=([^"&\s<]+)/.exec(getOutbox()[0]?.html ?? "")?.[1];
    expect(token).toBeTruthy();

    // A signed-in victim opens someone else's link: their own session must stay theirs.
    const res = await request(`/api/auth/verify-email?token=${token}`, { cookie: someone.cookie });
    expect(res.status).toBeLessThan(400);
    expect(res.headers.getSetCookie().some((c) => c.includes("session_token"))).toBe(false);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerified).toBe(true);
    const me = await request("/api/me", { cookie: someone.cookie });
    expect(me.body.data.user.id).toBe(someone.user.id);
  });

  it("drops a pre-existing password and its sessions when Google is linked", async () => {
    const victim = await createUser();
    const other = await createUser();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createAccount({
      userId: victim.user.id,
      providerId: "google",
      accountId: "google-sub-123",
    });

    const accounts = await prisma.account.findMany({ where: { userId: victim.user.id } });
    expect(accounts.map((a) => a.providerId)).toEqual(["google"]);
    expect((await request("/api/me", { cookie: victim.cookie })).status).toBe(401);
    expect((await request("/api/me", { cookie: other.cookie })).status).toBe(200);
    const signIn = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: victim.user.email, password: "correct-password-1" },
    });
    expect(signIn.status).toBe(401);
  });

  it("refuses a new sign-in for a banned user", async () => {
    const banned = await createUser({ banned: true });
    const res = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: banned.user.email, password: "correct-password-1" },
    });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("BANNED");
  });

  it("rejects an overlong name on sign-up and on update-user", async () => {
    const long = "x".repeat(101);
    const signUpRes = await request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password, name: long },
    });
    expect(signUpRes.status).toBe(400);
    expect(signUpRes.body.code).toBe("INVALID_NAME");

    const { cookie } = await createUser();
    const update = await request("/api/auth/update-user", { method: "POST", json: { name: long }, cookie });
    expect(update.status).toBe(400);
    expect(update.body.code).toBe("INVALID_NAME");
  });

  it("only accepts profile images from Google's avatar host", async () => {
    const { user, cookie } = await createUser();
    const setImage = (image: string | null) =>
      request("/api/auth/update-user", { method: "POST", json: { image }, cookie });

    for (const bad of ["https://attacker.example/t.gif", "http://lh3.googleusercontent.com/a.png", "not a url"]) {
      const res = await setImage(bad);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_IMAGE");
    }
    const google = "https://lh3.googleusercontent.com/a/abc=s96-c";
    expect((await setImage(google)).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).image).toBe(google);
    expect((await setImage(null)).status).toBe(200);
  });

  it("rejects request bodies over the size limit with 413", async () => {
    const res = await request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password, name: "A", padding: "x".repeat(200 * 1024) },
    });
    expect(res.status).toBe(413);
    expect(res.body.code).toBe("PAYLOAD_TOO_LARGE");
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it("lets an unverified user sign in", async () => {
    await signUp();
    const res = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password },
    });
    expect(res.status).toBe(200);
  });
});
