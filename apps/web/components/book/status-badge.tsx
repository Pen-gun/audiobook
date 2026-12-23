import type { BookStatus } from "@audiobook/shared";
import { Circle } from "lucide-react";

import { cn } from "@/lib/utils";

// Design system §8.11: the word is always shown, colour never carries the status alone.
const config: Record<BookStatus, { word: string; className: string }> = {
  DRAFT: { word: "Draft", className: "bg-muted text-muted-foreground" },
  PENDING: { word: "Pending", className: "bg-muted text-warning" },
  PUBLISHED: { word: "Published", className: "bg-accent text-accent-foreground" },
  ARCHIVED: { word: "Archived", className: "border border-border text-subtle-foreground" },
};

export function StatusBadge({ status }: { status: BookStatus }) {
  const { word, className } = config[status];
  return (
    <span
      className={cn(
        "text-label inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 whitespace-nowrap",
        className,
      )}
    >
      <Circle className="size-2 fill-current" aria-hidden />
      {word}
    </span>
  );
}
