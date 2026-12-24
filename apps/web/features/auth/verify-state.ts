export type VerifyView = "verifying" | "success" | "expired" | "incomplete" | "network";

/**
 * Maps a `verifyEmail` outcome to a view. A 4xx means the link is unusable, except 429: the link
 * may still be good, so it is treated like a network failure (retry), not "expired".
 */
export function verifyViewFor(
  result: { error?: { status?: number } | null } | "missing" | "throw",
): VerifyView {
  if (result === "missing") return "incomplete";
  if (result === "throw") return "network";
  if (!result.error) return "success";
  const status = result.error.status ?? 0;
  return status >= 400 && status < 500 && status !== 429 ? "expired" : "network";
}
