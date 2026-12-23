"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { initials } from "@/components/navbar/initials";
import { isActive } from "@/components/navbar/is-active";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import type { Me, Permissions } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { allowedSections } from "../sections";

export type AdminShellUser = NonNullable<Me>["user"];

/** Wraps a link in SheetClose inside the phone sheet so navigating closes it; a no-op on desktop. */
function Close({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return enabled ? <SheetClose asChild>{children}</SheetClose> : children;
}

/** Sections the user may open. Live permissions win once loaded; the server's snapshot covers first paint. */
function useVisibleSections(initial: Permissions) {
  const perms = usePermissions();
  return allowedSections(
    perms.isLoading ? initial : { isSuperAdmin: perms.isSuperAdmin, permissions: perms.permissions },
  );
}

const ITEM =
  "text-small flex h-10 items-center gap-3 rounded-sm px-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

export function AdminSidebarContent({
  user,
  initialPermissions,
  inSheet = false,
}: {
  user: AdminShellUser;
  initialPermissions: Permissions;
  inSheet?: boolean;
}) {
  const pathname = usePathname();
  const sections = useVisibleSections(initialPermissions);
  const { signOut, pending } = useSignOut();

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <Close enabled={inSheet}>
        <Link
          href="/admin"
          className="flex flex-col rounded-sm px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="font-serif text-xl font-medium">Earmark</span>
          <span className="text-label text-muted-foreground">Admin</span>
        </Link>
      </Close>
      <nav aria-label="Admin" className="flex flex-col gap-1">
        {sections.map((s) => {
          const active = isActive(pathname, s.href);
          const Icon = s.icon;
          return (
            <Close key={s.key} enabled={inSheet}>
              <Link
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  ITEM,
                  "relative font-medium",
                  active &&
                    "bg-accent text-accent-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {s.label}
              </Link>
            </Close>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-2 border-t pt-4">
        <Close enabled={inSheet}>
          <Link href="/" className={cn(ITEM, "text-muted-foreground hover:text-foreground")}>
            <ArrowLeft className="size-4" aria-hidden />
            Back to Earmark
          </Link>
        </Close>
        <div className="flex items-center gap-2 px-3">
          <Avatar className="size-7">
            {user.image ? <AvatarImage src={user.image} alt="" /> : null}
            <AvatarFallback aria-hidden className="text-xs">
              {initials(user.name, user.email)}
            </AvatarFallback>
          </Avatar>
          <span className="text-small min-w-0 truncate">{user.name}</span>
        </div>
        <Button variant="link" size="sm" className="justify-start px-3" disabled={pending} onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

/** Fixed 240px column from `lg`; below that the top bar's sheet carries the same content. */
export function AdminSidebar(props: { user: AdminShellUser; initialPermissions: Permissions }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r bg-card lg:block">
      <AdminSidebarContent {...props} />
    </aside>
  );
}
