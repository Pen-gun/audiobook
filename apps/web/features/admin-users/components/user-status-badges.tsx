import { StatusPill } from "@/features/admin/components/status-pill";
import type { AdminUser } from "@/lib/api-types";

/** Banned or Active, plus a badge when the email is not verified (worded in full on the detail page). */
export function UserStatusBadges({
  user,
  variant,
}: {
  user: Pick<AdminUser, "bannedAt" | "emailVerified">;
  variant: "list" | "detail";
}) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {user.bannedAt ? <StatusPill tone="destructive">Banned</StatusPill> : <StatusPill tone="success">Active</StatusPill>}
      {user.emailVerified ? null : (
        <StatusPill tone="neutral">{variant === "list" ? "Unverified" : "Email not verified"}</StatusPill>
      )}
    </span>
  );
}
