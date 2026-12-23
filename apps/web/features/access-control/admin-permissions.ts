import type { PermissionKey } from "@audiobook/shared";

/** Holding any of these makes a user "admin-capable": the navbar shows Admin and S7 guards /admin with it. */
export const ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  "book:create",
  "book:update:own",
  "book:update:any",
  "book:publish",
  "book:import",
  "genre:manage",
  "user:read",
  "role:manage",
];
