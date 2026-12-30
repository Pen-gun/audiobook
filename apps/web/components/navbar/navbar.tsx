"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Container } from "@/components/container";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { useReturnTo } from "@/lib/use-return-to";
import { AccountMenu } from "./account-menu";
import { NavLinks } from "./nav-links";
import { MobileMenu } from "./mobile-menu";
import { NavSearch } from "./nav-search";
import { useScrolled } from "./use-scrolled";

/** Signed-out actions. Split out so the `useSearchParams` Suspense boundary stays small. */
function SignedOutActions() {
  const returnTo = useReturnTo();

  return (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link href={`/sign-in${returnTo}`}>Sign in</Link>
      </Button>
      <Button asChild size="sm" className="hidden md:inline-flex">
        <Link href={`/sign-up${returnTo}`}>Sign up</Link>
      </Button>
    </>
  );
}

function AccountSlot() {
  const me = useMe();
  if (me.isPending) return <Skeleton className="size-8 rounded-full" aria-hidden />;
  // Errors other than 401 count as signed out.
  if (me.data) return <AccountMenu user={me.data.user} />;
  return (
    <Suspense fallback={<Skeleton className="size-8 rounded-full" aria-hidden />}>
      <SignedOutActions />
    </Suspense>
  );
}

export function Navbar() {
  const scrolled = useScrolled();

  return (
    <header
      data-scrolled={scrolled}
      className="sticky top-0 z-40 border-b border-transparent bg-background transition-colors duration-fast ease-standard data-[scrolled=true]:border-border"
    >
      <Container>
        <nav aria-label="Main" className="flex h-16 items-center gap-4">
          <MobileMenu />
          <Link href="/" aria-label="Gyanfy home" className="shrink-0">
            {/* The narrowest phones have room for the name only. */}
            <Logo markClassName="max-[359px]:hidden" />
          </Link>
          <NavLinks className="ml-2 hidden md:flex" />
          <div data-slot="nav-actions" className="ml-auto flex items-center gap-2">
            <NavSearch />
            <div className="hidden md:block">
              <ThemeToggle />
            </div>
            <AccountSlot />
          </div>
        </nav>
      </Container>
    </header>
  );
}
