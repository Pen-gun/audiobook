import { isIP } from "node:net";

type Env = Record<string, string | undefined>;

export type IpAddressOptions = { ipAddressHeaders?: string[]; trustedProxies?: string[] };

const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function isIpOrCidr(entry: string): boolean {
  const [ip, bits, ...rest] = entry.split("/");
  if (rest.length > 0 || !ip) return false;
  const family = isIP(ip);
  if (family === 0) return false;
  if (bits === undefined) return true;
  const n = Number(bits);
  return /^\d+$/.test(bits) && n >= 0 && n <= (family === 4 ? 32 : 128);
}

/**
 * Better Auth `advanced.ipAddress` from env (used for its rate limiter):
 * - TRUSTED_PROXY_HEADERS: headers to read the client IP from, in order, e.g.
 *   `cf-connecting-ip` or `x-forwarded-for`. List only headers your proxy sets.
 * - TRUSTED_PROXIES: IPs/CIDRs of your reverse proxies; lets Better Auth walk a
 *   multi-hop `x-forwarded-for` chain to the first untrusted address.
 * Returns undefined when neither is set, so Better Auth's defaults apply.
 */
export function buildIpAddressOptions(env: Env): IpAddressOptions | undefined {
  const headers = list(env.TRUSTED_PROXY_HEADERS).map((h) => h.toLowerCase());
  const proxies = list(env.TRUSTED_PROXIES);
  const invalid = proxies.filter((p) => !isIpOrCidr(p));
  if (invalid.length > 0) {
    throw new Error(`TRUSTED_PROXIES has invalid IP/CIDR entries: ${invalid.join(", ")}`);
  }
  if (headers.length === 0 && proxies.length === 0) return undefined;
  return {
    ...(headers.length ? { ipAddressHeaders: headers } : {}),
    ...(proxies.length ? { trustedProxies: proxies } : {}),
  };
}

/** Startup warning text when production has no client-IP configuration, else null. */
export function ipAddressWarning(env: Env): string | null {
  if (env.NODE_ENV !== "production" || buildIpAddressOptions(env)) return null;
  return (
    "TRUSTED_PROXY_HEADERS / TRUSTED_PROXIES are not set: Better Auth may not resolve client IPs, " +
    "so sign-in rate limits can group all users into one bucket. Set them for your proxy setup (see README)."
  );
}
