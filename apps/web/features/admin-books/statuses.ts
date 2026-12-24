import type { BookStatus } from "@audiobook/shared";

// A record, so a status the API adds later fails to compile here. Its runtime list stays out of the client bundle.
export const STATUS_LABELS: Record<BookStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Pending",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

export const BOOK_STATUSES = Object.keys(STATUS_LABELS) as BookStatus[];
