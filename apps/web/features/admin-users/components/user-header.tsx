import type { AdminUser } from "@/lib/api-types";
import { formatDate } from "@/lib/format";
import { displayName } from "../display-name";
import { UserAvatar } from "./user-avatar";
import { UserStatusBadges } from "./user-status-badges";

export function UserHeader({ user }: { user: AdminUser }) {
  const meta = [
    user.email,
    `Joined ${formatDate(user.createdAt)}`,
    ...(user.bannedAt ? [`Banned ${formatDate(user.bannedAt)}`] : []),
  ].join(" · ");
  return (
    <header className="mb-6 flex flex-col gap-4 border-b pb-6 md:flex-row md:items-start md:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <UserAvatar user={user} className="size-14" />
        <div className="min-w-0">
          <h1 className="text-h2 font-serif break-words md:text-h1">{displayName(user)}</h1>
          <p className="text-small mt-1 break-words text-muted-foreground">{meta}</p>
        </div>
      </div>
      <UserStatusBadges user={user} variant="detail" />
    </header>
  );
}
