import { beforeEach, describe, expect, it } from "vitest";

import { clearOutbox, getOutbox } from "#src/lib/email";
import { prisma } from "#src/lib/prisma-helper";

import { resetDb } from "./helpers/db";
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

  it("lets an unverified user sign in", async () => {
    await signUp();
    const res = await request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password },
    });
    expect(res.status).toBe(200);
  });
});
