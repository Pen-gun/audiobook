import type { AccessLevel, BookStatus } from "@audiobook/shared";

export type CanListenResult =
  | { ok: true }
  | { ok: false; code: "UNAUTHENTICATED" | "EMAIL_NOT_VERIFIED" | "BOOK_UNAVAILABLE" | "PREMIUM_REQUIRED" };

export function canListen(
  user: { emailVerified: boolean } | null,
  book: { status: BookStatus; accessLevel: AccessLevel },
): CanListenResult {
  if (book.status !== "PUBLISHED") return { ok: false, code: "BOOK_UNAVAILABLE" };
  if (!user) return { ok: false, code: "UNAUTHENTICATED" };
  if (!user.emailVerified) return { ok: false, code: "EMAIL_NOT_VERIFIED" };
  // Phase 1 has no subscriptions, so PREMIUM is never listenable.
  if (book.accessLevel === "PREMIUM") return { ok: false, code: "PREMIUM_REQUIRED" };
  return { ok: true };
}
