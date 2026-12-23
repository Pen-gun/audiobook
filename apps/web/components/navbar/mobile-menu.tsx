"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ADMIN_PERMISSIONS } from "@/features/access-control/admin-permissions";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { isActive } from "./is-active";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

const ROW = "h-12 w-full justify-start px-3 font-normal";

function MenuLink({ href, children, current }: { href: string; children: React.ReactNode; current?: boolean }) {
  return (
    <SheetClose asChild>
      <Button asChild variant="ghost" className={ROW}>
        <Link href={href} aria-current={current ? "page" : undefined}>
          {children}
        </Link>
      </Button>
    </SheetClose>
  );
}

function SignUpLink() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const returnTo = encodeURIComponent(search ? `${pathname}?${search}` : pathname);
  return (
    <SheetClose asChild>
      <Button asChild className="w-full">
        <Link href={`/sign-up?returnTo=${returnTo}`}>Sign up free</Link>
      </Button>
    </SheetClose>
  );
}

function ThemeSegmented() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex items-center justify-between gap-4 px-4">
      <span id="mobile-theme-label" className="text-body">
        Theme
      </span>
      {/* Radix renders a single-type group's items as role="radio" with aria-checked; the root is made a radiogroup here. */}
      <ToggleGroup
        type="single"
        variant="outline"
        role="radiogroup"
        aria-labelledby="mobile-theme-label"
        value={theme ?? ""}
        // A single-type group lets the active item be toggled off; a radio group must not.
        onValueChange={(value) => value && setTheme(value)}
      >
        {THEMES.map((t) => (
          <ToggleGroupItem key={t.value} value={t.value}>
            {t.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const me = useMe();
  const perms = usePermissions();
  const { signOut } = useSignOut();
  const signedIn = !!me.data;
  const showAdmin = signedIn && !perms.isLoading && (perms.isSuperAdmin || perms.canAny(...ADMIN_PERMISSIONS));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-md" aria-label="Menu" className="-ml-2 md:hidden">
          <Menu className="size-5" strokeWidth={1.75} aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="gap-2 pb-4">
        <SheetHeader className="sr-only">
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription>Site links, theme and account actions.</SheetDescription>
        </SheetHeader>
        <nav aria-label="Menu" className="flex flex-col px-1 pt-4">
          <MenuLink href="/" current={isActive(pathname, "/")}>
            Home
          </MenuLink>
          <MenuLink href="/browse" current={isActive(pathname, "/browse")}>
            Browse
          </MenuLink>
          {signedIn ? (
            <MenuLink href="/library" current={isActive(pathname, "/library")}>
              Library
            </MenuLink>
          ) : null}
          {showAdmin ? <MenuLink href="/admin/books">Admin</MenuLink> : null}
        </nav>
        <Separator />
        <ThemeSegmented />
        <Separator />
        <div className="flex flex-col px-4">
          {/* Nothing here until `me` is known, so neither Sign up free nor Sign out flashes. */}
          {me.isPending ? null : signedIn ? (
            <Button
              variant="ghost"
              className={ROW}
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
            >
              Sign out
            </Button>
          ) : (
            <Suspense fallback={null}>
              <SignUpLink />
            </Suspense>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
