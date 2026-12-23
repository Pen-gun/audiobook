"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Library, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
import { refreshAuthState } from "@/features/access-control/api/refresh-auth-state";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import type { Me } from "@/lib/api-types";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { initials } from "./initials";

export function AccountMenu({ user }: { user: NonNullable<Me>["user"] }) {
  const qc = useQueryClient();
  const router = useRouter();
  const perms = usePermissions();
  const showAdmin = !perms.isLoading && (perms.isSuperAdmin || perms.canAny(...ADMIN_PERMISSIONS));

  async function signOut() {
    try {
      const result = await authClient.signOut();
      if (result?.error) throw new Error(result.error.message || "Couldn't sign out");
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't sign out");
      return;
    }
    // Drop the cached user first so the navbar doesn't flash the old avatar during the refetch.
    qc.setQueryData(qk.me, null);
    qc.removeQueries({ queryKey: qk.permissions });
    await refreshAuthState(qc);
    router.push("/");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Avatar>
          {user.image ? <AvatarImage src={user.image} alt="" /> : null}
          <AvatarFallback className="text-xs font-medium">{initials(user.name, user.email)}</AvatarFallback>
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
            <Link href="/admin/books">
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
