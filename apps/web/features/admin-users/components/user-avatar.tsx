import { initials } from "@/components/navbar/initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { AdminUser } from "@/lib/api-types";

export function UserAvatar({ user, className }: { user: AdminUser; className?: string }) {
  return (
    <Avatar className={className}>
      {user.image ? <AvatarImage src={user.image} alt="" /> : null}
      <AvatarFallback aria-hidden>{initials(user.name, user.email)}</AvatarFallback>
    </Avatar>
  );
}
