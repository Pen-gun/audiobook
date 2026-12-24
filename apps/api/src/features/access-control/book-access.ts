import { type PermissionContext, canOnResource, hasPermission } from "@audiobook/shared";

/**
 * Read-only admin view of a book in any status (detail, draft preview): its
 * editors (book:update own/any), its creator (book:create), or any reviewer
 * (book:publish) so moderators can review before publishing. Write routes keep
 * their own checks.
 */
export function canReadBook(access: PermissionContext, ownerId: string): boolean {
  return (
    hasPermission(access, "book:publish") ||
    canOnResource(access, "book:update", ownerId) ||
    (hasPermission(access, "book:create") && ownerId === access.userId)
  );
}
