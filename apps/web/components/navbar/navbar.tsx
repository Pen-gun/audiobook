"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { NavLinks } from "./nav-links";
import { NavSearch } from "./nav-search";

/** Signed-out actions. Split out so the `useSearchParams` Suspense boundary stays small. */
function SignedOutActions() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const returnTo = encodeURIComponent(search ? `${pathname}?${search}` : pathname);

  return (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link href={`/sign-in?returnTo=${returnTo}`}>Sign in</Link>
      </Button>
      <Button asChild size="sm" className="hidden md:inline-flex">
        <Link href={`/sign-up?returnTo=${returnTo}`}>Sign up</Link>
      </Button>
    </>
  );
}

function AccountSlot() {
  const me = useMe();
  if (me.isPending) return <Skeleton className="size-8 rounded-full" aria-hidden />;
  // Signed in: the account menu lands in the next task. Errors other than 401 count as signed out.
  if (me.data) return null;
  return (
    <Suspense fallback={<Skeleton className="size-8 rounded-full" aria-hidden />}>
      <SignedOutActions />
    </Suspense>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled}
      className="sticky top-0 z-40 border-b border-transparent bg-background transition-colors duration-fast ease-standard data-[scrolled=true]:border-border"
    >
      <nav aria-label="Main" className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-4 px-4 md:px-6 lg:px-8">
        <Link href="/" aria-label="Earmark home" className="font-serif text-[1.375rem] leading-none font-medium">
          Earmark
        </Link>
        <NavLinks className="ml-2 hidden md:flex" />
        <div className="ml-auto flex items-center gap-2">
          <NavSearch />
          <div className="hidden md:block">
            <ThemeToggle />
          </div>
          <AccountSlot />
        </div>
      </nav>
    </header>
  );
}
