"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FilterGroup } from "./filter-options";

/** The search text and the chosen filters, each removable, with Clear all. Renders nothing when none is active. */
export function ActiveFilters({
  q,
  groups,
  onClearAll,
}: {
  q: string | null;
  groups: FilterGroup[];
  onClearAll: () => void;
}) {
  const active = groups.filter((g) => g.value !== null);
  if (!q && active.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
      {q ? <p className="text-body font-medium break-words">{`Results for "${q}"`}</p> : null}
      {/* On a phone the chips scroll inside this row; the padding keeps their focus ring from being clipped. */}
      <div
        role="group"
        aria-label="Active filters"
        className="-m-1 flex min-w-0 items-center gap-2 overflow-x-auto p-1 md:flex-wrap md:overflow-visible"
      >
        {active.map((group) => (
          <button
            key={group.id}
            type="button"
            aria-label={`Remove filter ${group.valueLabel}`}
            onClick={() => group.set(null)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 text-small whitespace-nowrap text-accent-foreground transition-colors duration-fast ease-standard hover:bg-accent/80 pointer-coarse:min-h-11"
          >
            <X aria-hidden className="size-4" />
            {group.valueLabel}
          </button>
        ))}
        <Button type="button" variant="link" size="sm" className="shrink-0 first:pl-0 md:first:pl-3" onClick={onClearAll}>
          Clear all
        </Button>
      </div>
    </div>
  );
}
