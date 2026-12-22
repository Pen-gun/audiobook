import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async () => {
        throw new Error("network down");
      },
    };
  },
}));

import { sendEmail } from "#src/lib/email";

describe("sendEmail", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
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
});
