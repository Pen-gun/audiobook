import { buildIpAddressOptions, ipAddressWarning } from "#src/lib/authHelper/ip-address";

describe("Better Auth ipAddress options from env", () => {
  it("maps TRUSTED_PROXY_HEADERS and TRUSTED_PROXIES", () => {
    expect(
      buildIpAddressOptions({
        TRUSTED_PROXY_HEADERS: " CF-Connecting-IP , x-forwarded-for ",
        TRUSTED_PROXIES: "10.0.0.1, 10.0.1.0/24",
      }),
    ).toEqual({
      ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      trustedProxies: ["10.0.0.1", "10.0.1.0/24"],
    });
  });

  it("returns undefined when neither is set (Better Auth defaults apply)", () => {
    expect(buildIpAddressOptions({})).toBeUndefined();
    expect(buildIpAddressOptions({ TRUSTED_PROXY_HEADERS: " ", TRUSTED_PROXIES: "" })).toBeUndefined();
  });

  it("rejects an invalid trusted proxy entry", () => {
    expect(() => buildIpAddressOptions({ TRUSTED_PROXIES: "not-an-ip" })).toThrow(/TRUSTED_PROXIES/);
  });

  it("warns only in production when nothing is configured", () => {
    expect(ipAddressWarning({ NODE_ENV: "production" })).toMatch(/rate limit/i);
    expect(ipAddressWarning({ NODE_ENV: "production", TRUSTED_PROXY_HEADERS: "x-real-ip" })).toBeNull();
    expect(ipAddressWarning({ NODE_ENV: "development" })).toBeNull();
  });

  it("the auth instance uses the builder", async () => {
    vi.resetModules();
    process.env.TRUSTED_PROXY_HEADERS = "x-real-ip";
    try {
      const { auth } = await import("#src/lib/authHelper/auth");
      expect(auth.options.advanced?.ipAddress).toEqual({ ipAddressHeaders: ["x-real-ip"] });
    } finally {
      delete process.env.TRUSTED_PROXY_HEADERS;
      vi.resetModules();
    }
  });
});
