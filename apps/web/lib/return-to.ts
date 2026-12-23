const BASE = "http://local.invalid";
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/**
 * Returns `raw` only when it is a same-origin path; anything else becomes "/".
 * Control characters are rejected because browsers strip tabs and newlines inside URLs,
 * which turns "/\t/evil.com" into "//evil.com".
 */
export function safeReturnTo(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (CONTROL_CHARS.test(raw)) return "/";
  try {
    const url = new URL(raw, BASE);
    if (url.origin !== BASE) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
