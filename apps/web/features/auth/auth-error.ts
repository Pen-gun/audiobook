import { OFFLINE } from "@/lib/unwrap";

export type AuthErrorContext = "sign-in" | "sign-up" | "reset";

/** Shown when the Google flow fails: as a toast from the button, as the alert after the `?error=google` redirect. */
export const GOOGLE_FAILED = "Google sign-in didn't work. Try again or use your email.";

const GENERIC = "Something went wrong. Try again.";

/**
 * Maps an auth failure to its form-level alert copy. Accepts a Better Auth `error`
 * result, an `ApiError`, or a thrown value: Better Auth's client does not catch fetch
 * failures, so a network drop arrives as a thrown `TypeError`, not as a returned `error`.
 * Codes the pages handle themselves (field errors, expired-token view) are not mapped here.
 */
export function authErrorMessage(err: unknown, context: AuthErrorContext): string {
  if (err instanceof TypeError) return OFFLINE;
  const { status, code } = (err ?? {}) as { status?: number; code?: string };
  if (status === 0) return OFFLINE;
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  if (context === "sign-in") {
    if (code === "BANNED") return "This account has been suspended.";
    if (code === "INVALID_EMAIL_OR_PASSWORD" || status === 401) {
      return "That email and password don't match. Try again or reset your password.";
    }
  }
  return GENERIC;
}
