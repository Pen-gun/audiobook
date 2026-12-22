import app from "#src/app";
import { validateEnv } from "#src/lib/env";
import { sendEmail } from "#src/lib/email";
import { request } from "./helpers/request";

// A route that always fails, to exercise onError. Registered before the first request.
app.get("/__boom", () => {
  throw new Error("boom");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const logged = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");

describe("env", () => {
  it("requires RESEND_API_KEY when NODE_ENV=production", () => {
    expect(() => validateEnv({ ...process.env, NODE_ENV: "production", RESEND_API_KEY: "" })).toThrow(
      /RESEND_API_KEY/,
    );
    expect(() => validateEnv({ ...process.env, NODE_ENV: "production", RESEND_API_KEY: "re_x" })).not.toThrow();
    expect(() => validateEnv({ ...process.env, NODE_ENV: "development", RESEND_API_KEY: "" })).not.toThrow();
  });
});

describe("no tokens in logs", () => {
  it("email console fallback is silent in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    await sendEmail({ to: "a@example.test", subject: "Reset", html: "token=secret-token-123" });
    expect(logged(out)).not.toContain("secret-token-123");
  });

  it("request log line has no query string", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    await request("/api/auth/verify-email?token=abc123secret");
    const text = logged(out);
    expect(text).toContain("/api/auth/verify-email");
    expect(text).not.toContain("abc123secret");
  });
});

describe("request ids", () => {
  it("a 500 carries X-Request-Id and the error log line contains it", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request("/api/__boom");
    expect(res.status).toBe(500);
    const id = res.headers.get("x-request-id");
    expect(id).toBeTruthy();
    const line = [...out.mock.calls, ...err.mock.calls]
      .map((c) => String(c[0]))
      .find((l) => l.includes('"http.error"'));
    expect(line).toBeDefined();
    const parsed = JSON.parse(line!);
    expect(parsed).toMatchObject({ level: "error", event: "http.error", requestId: id, method: "GET", path: "/api/__boom" });
    expect(parsed.stack).toContain("boom");
  });

  it("success responses also carry X-Request-Id", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await request("/api/health");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});
