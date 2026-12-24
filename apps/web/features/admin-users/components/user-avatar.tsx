import { initials } from "@/components/navbar/initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { AdminUser } from "@/lib/api-types";

/** Accounts made with Google can have no name: the email stands in for it. */
export function displayName(user: Pick<AdminUser, "name" | "email">): string {
  return user.name.trim() || user.email;
}

export function UserAvatar({ user, className }: { user: AdminUser; className?: string }) {
  return (
    <Avatar className={className}>
      {user.image ? <AvatarImage src={user.image} alt="" /> : null}
      <AvatarFallback aria-hidden>{initials(user.name, user.email)}</AvatarFallback>
    </Avatar>
  );
}
