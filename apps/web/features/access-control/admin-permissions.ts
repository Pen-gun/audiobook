import type { PermissionKey } from "@audiobook/shared";
import { ADMIN_SECTIONS } from "../admin/sections";

/** Holding any of these makes a user "admin-capable": the navbar shows Admin and S7 guards /admin with it. Derived from ADMIN_SECTIONS. */
export const ADMIN_PERMISSIONS: readonly PermissionKey[] = [...new Set(ADMIN_SECTIONS.flatMap((s) => s.anyOf))];
