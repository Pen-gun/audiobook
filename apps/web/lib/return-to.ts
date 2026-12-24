const BASE = "http://local.invalid";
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
    // Dot segments and backslashes can collapse into a leading "//" after normalisation
    // ("/.//evil.com"), so check the normalised path too, then return the original input.
    if (url.pathname.startsWith("//") || url.pathname.startsWith("/\\")) return "/";
    return raw;
  } catch {
    return "/";
  }
}

/** The `?returnTo=…` suffix for auth-page links: "" when `raw` is "/" or unsafe. */
export function returnToSuffix(raw: string | null | undefined): string {
  const target = safeReturnTo(raw);
  return target === "/" ? "" : `?returnTo=${encodeURIComponent(target)}`;
}
