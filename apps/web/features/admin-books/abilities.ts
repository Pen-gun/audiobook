import type { AdminBook, PermissionKey, Permissions } from "@audiobook/shared";

export type BookAbilities = {
  canEdit: boolean;
  canArchive: boolean;
  canPublish: boolean;
  canDeletePermanently: boolean;
};

/**
 * What the user may do with a book. Mirrors the API (features/admin-books/server/route.ts and canOnResource in
 * @audiobook/shared): it only decides what to show, the API checks every call again.
 */
export function bookAbilities(
  p: Permissions,
  meId: string,
  book: Pick<AdminBook, "ownerId" | "status">,
): BookAbilities {
  const has = (key: PermissionKey) => p.isSuperAdmin || p.permissions.includes(key);
  const onBook = (action: "book:update" | "book:delete") =>
    has(`${action}:any`) || (has(`${action}:own`) && book.ownerId === meId);
  return {
    canEdit: onBook("book:update"),
    canArchive: onBook("book:delete"),
    canPublish: has("book:publish"),
    // Not a permission: the API's DELETE takes super admins only, and only for archived books.
    canDeletePermanently: p.isSuperAdmin && book.status === "ARCHIVED",
  };
}
