import { canEditBook, type AdminBook, type PermissionKey, type Permissions } from "@audiobook/shared";

export type BookAbilities = {
  canEdit: boolean;
  canArchive: boolean;
  canPublish: boolean;
  canDeletePermanently: boolean;
};

/**
 * What the user may do with a book. Mirrors the API (features/admin-books/server/route.ts and the checks in
 * @audiobook/shared): it only decides what to show, the API checks every call again.
 */
export function bookAbilities(
  p: Permissions,
  meId: string,
  book: Pick<AdminBook, "ownerId" | "status">,
): BookAbilities {
  const has = (key: PermissionKey) => p.isSuperAdmin || p.permissions.includes(key);
  return {
    canEdit: canEditBook({ userId: meId, isSuperAdmin: p.isSuperAdmin, permissions: new Set(p.permissions) }, book),
    canArchive: has("book:delete:any") || (has("book:delete:own") && book.ownerId === meId),
    canPublish: has("book:publish"),
    // Not a permission: the API's DELETE takes super admins only, and only for archived books.
    canDeletePermanently: p.isSuperAdmin && book.status === "ARCHIVED",
  };
}
