"use client";

import { Library, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ADMIN_PERMISSIONS } from "@/features/access-control/admin-permissions";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import type { Me } from "@/lib/api-types";
import { initials } from "./initials";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";

export function AccountMenu({ user }: { user: NonNullable<Me>["user"] }) {
  const perms = usePermissions();
  const showAdmin = !perms.isLoading && (perms.isSuperAdmin || perms.canAny(...ADMIN_PERMISSIONS));

  const { signOut } = useSignOut();

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Avatar>
          {/* Keep this as sr-only text, not aria-label: the visible initials would then fail axe's
              label-content-name-mismatch (WCAG 2.5.3). */}
          <span className="sr-only">Account menu</span>
          {user.image ? <AvatarImage src={user.image} alt="" /> : null}
          <AvatarFallback aria-hidden className="text-xs font-medium">{initials(user.name, user.email)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="max-w-52 truncate text-sm font-medium">{user.name}</p>
          <p className="max-w-52 truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/library">
            <Library aria-hidden />
            Your library
          </Link>
        </DropdownMenuItem>
        {showAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldCheck aria-hidden />
              Admin
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
