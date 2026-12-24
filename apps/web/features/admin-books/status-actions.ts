import type { AdminBook, BookStatus } from "@audiobook/shared";
import type { BookAbilities } from "./abilities";

export type StatusAction = {
  key: "publish" | "submit" | "toDraft" | "unpublish" | "restore";
  label: string;
  target: BookStatus;
  /** Set when the action is offered but cannot be used yet. */
  disabledReason?: string;
};

/**
 * What the status card offers, most important first. The same rules as POST /api/admin/books/:id/status: only a
 * publisher publishes, a publisher or an editor takes a published book down, and an editor makes the other moves.
 * Archiving has its own place in the danger zone.
 */
export function statusActions(
  book: Pick<AdminBook, "status" | "chapters">,
  { canEdit, canPublish }: Pick<BookAbilities, "canEdit" | "canPublish">,
): StatusAction[] {
  const publish: StatusAction = {
    key: "publish",
    label: "Publish",
    target: "PUBLISHED",
    ...(book.chapters.length === 0 ? { disabledReason: "Add at least one chapter to publish." } : {}),
  };
  switch (book.status) {
    case "DRAFT":
      if (canPublish) return [publish];
      return canEdit ? [{ key: "submit", label: "Submit for review", target: "PENDING" }] : [];
    case "PENDING":
      return [
        ...(canPublish ? [publish] : []),
        ...(canEdit ? [{ key: "toDraft", label: "Back to draft", target: "DRAFT" } as const] : []),
      ];
    case "PUBLISHED":
      return canPublish || canEdit ? [{ key: "unpublish", label: "Unpublish", target: "DRAFT" }] : [];
    case "ARCHIVED":
      return canEdit ? [{ key: "restore", label: "Restore to draft", target: "DRAFT" }] : [];
  }
}
