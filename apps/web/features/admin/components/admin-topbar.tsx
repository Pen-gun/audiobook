"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { isActive } from "@/components/navbar/is-active";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Permissions } from "@/lib/api-types";
import { ADMIN_SECTIONS } from "../sections";
import { AdminSidebarContent, type AdminShellUser } from "./admin-sidebar";

/** 56px bar below `lg`; the menu button opens the sidebar content in a left sheet. */
export function AdminTopbar({ user, initialPermissions }: { user: AdminShellUser; initialPermissions: Permissions }) {
  const pathname = usePathname();
  const current = ADMIN_SECTIONS.find((s) => isActive(pathname, s.href));

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-2 lg:hidden">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon-md" aria-label="Admin menu">
            <Menu className="size-5" strokeWidth={1.75} aria-hidden />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="gap-0 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Admin menu</SheetTitle>
            <SheetDescription>Admin sections and account actions.</SheetDescription>
          </SheetHeader>
          <AdminSidebarContent user={user} initialPermissions={initialPermissions} inSheet />
        </SheetContent>
      </Sheet>
      <p className="text-body truncate font-medium">Earmark Admin{current ? ` · ${current.label}` : ""}</p>
    </header>
  );
}
