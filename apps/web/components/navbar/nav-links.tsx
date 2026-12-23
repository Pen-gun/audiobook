"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { cn } from "@/lib/utils";
import { isActive } from "./is-active";

const LINKS = [
  { href: "/", label: "Home", signedInOnly: false },
  { href: "/browse", label: "Browse", signedInOnly: false },
  { href: "/library", label: "Library", signedInOnly: true },
] as const;

export function NavLinks({ className }: { className?: string }) {
  const pathname = usePathname();
  const me = useMe();
  const signedIn = !!me.data;

  return (
    <ul className={cn("flex items-center gap-1", className)}>
      {LINKS.filter((link) => !link.signedInOnly || signedIn).map((link) => {
        const active = isActive(pathname, link.href);
        return (
          <li key={link.href}>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="font-medium after:absolute after:inset-x-3 after:-bottom-3 after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity after:duration-fast after:ease-standard aria-[current=page]:after:opacity-100"
            >
              <Link href={link.href} aria-current={active ? "page" : undefined}>
                {link.label}
              </Link>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
