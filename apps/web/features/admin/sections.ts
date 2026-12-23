// Client-safe: imported by client components (sidebar, navbar). Must not import server-only code.
import type { PermissionKey, Permissions } from "@audiobook/shared";
import { BookOpen, Download, ShieldCheck, Tags, Users, type LucideIcon } from "lucide-react";

export type AdminSectionKey = "books" | "imports" | "genres" | "users" | "roles";

export type AdminSection = {
  key: AdminSectionKey;
  label: string;
  href: string;
  icon: LucideIcon;
  anyOf: PermissionKey[];
};

/** Single source for the sidebar, the /admin redirect and each page's guard. Order is display order. */
export const ADMIN_SECTIONS: AdminSection[] = [
  {
    key: "books",
    label: "Books",
    href: "/admin/books",
    icon: BookOpen,
    anyOf: ["book:create", "book:update:own", "book:update:any", "book:publish"],
  },
  { key: "imports", label: "Imports", href: "/admin/imports", icon: Download, anyOf: ["book:import"] },
  { key: "genres", label: "Genres", href: "/admin/genres", icon: Tags, anyOf: ["genre:manage"] },
  { key: "users", label: "Users", href: "/admin/users", icon: Users, anyOf: ["user:read"] },
  { key: "roles", label: "Roles", href: "/admin/roles", icon: ShieldCheck, anyOf: ["role:manage"] },
];

export function canSeeSection(section: AdminSection, p: Permissions): boolean {
  return p.isSuperAdmin || section.anyOf.some((k) => p.permissions.includes(k));
}

export function allowedSections(p: Permissions): AdminSection[] {
  return ADMIN_SECTIONS.filter((s) => canSeeSection(s, p));
}

export function firstAllowedSection(p: Permissions): string | null {
  return allowedSections(p)[0]?.href ?? null;
}
