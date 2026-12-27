import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendState = vi.hoisted(() => ({
  sent: [] as Array<{ from: string; to: string; subject: string; html: string }>,
  fail: true,
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async (payload: { from: string; to: string; subject: string; html: string }) => {
        sendState.sent.push(payload);
        if (sendState.fail) throw new Error("network down");
        return { error: null };
      },
    };
  },
}));

import { clearOutbox, getOutbox, sendEmail } from "#src/lib/email";

import { resetDb } from "./helpers/db";
import { request } from "./helpers/request";

const email = "branding-listener@example.test";
const password = "correct-horse-battery-1";

describe("sendEmail", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    sendState.sent.length = 0;
    sendState.fail = true;
  });

  it("never rejects when Resend throws, and logs the failure", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "re_fake");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      sendEmail({ to: "a@example.test", subject: "s", html: "<p>x</p>" }),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    expect(String(spy.mock.calls[0]?.[0])).toContain("[email] send failed");
  });

  it("sends from the Eartone default sender when EMAIL_FROM is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "re_fake");
    vi.stubEnv("EMAIL_FROM", "");
    sendState.fail = false;
    await sendEmail({ to: "a@example.test", subject: "s", html: "<p>x</p>" });
    expect(sendState.sent).toHaveLength(1);
    expect(sendState.sent[0]?.from).toBe("Eartone <onboarding@resend.dev>");
  });
});

describe("auth email branding", () => {
  beforeEach(async () => {
    await resetDb();
    clearOutbox();
  });

  it("reset password email says Eartone", async () => {
    await request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password, name: "Branding Listener" },
    });
    clearOutbox();
    const res = await request("/api/auth/request-password-reset", {
      method: "POST",
      json: { email, redirectTo: "http://localhost:3001/reset-password" },
    });
    expect(res.status).toBe(200);
    const outbox = getOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.html).toContain("Choose a new password for your Eartone account.");
  });

  it("verification email says Eartone", async () => {
    await request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password, name: "Branding Listener" },
    });
    const outbox = getOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.html).toContain("Confirm your email to start listening on Eartone.");
  });
});
