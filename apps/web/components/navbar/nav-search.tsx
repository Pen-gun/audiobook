"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function NavSearch() {
  const pathname = usePathname();
  const router = useRouter();
  const [value, setValue] = useState("");
  // /browse has its own search field.
  const onBrowse = pathname === "/browse";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = value.trim();
    router.push(q ? `/browse?q=${encodeURIComponent(q)}` : "/browse");
  }

  return (
    <>
      {!onBrowse && (
        <form role="search" onSubmit={onSubmit} className="relative hidden md:block">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search"
            placeholder="Search by title, author or narrator"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="w-60 pl-9 lg:w-80"
          />
        </form>
      )}
      <Button asChild variant="ghost" size="icon-md" className="md:hidden">
        <Link href="/browse?focus=search" aria-label="Search">
          <Search className="size-5" strokeWidth={1.75} aria-hidden />
        </Link>
      </Button>
    </>
  );
}
