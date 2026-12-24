import { beforeEach, describe, expect, it } from "vitest";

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

  it("lets an unverified user sign in", async () => {
    await signUp();
    const res = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password },
    });
    expect(res.status).toBe(200);
  });
});
