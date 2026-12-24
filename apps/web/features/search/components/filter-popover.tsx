"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FilterOptions, type FilterGroup } from "./filter-options";

/** Desktop: one filter as a button that opens its radio list. The trigger shows the chosen value. */
export function FilterPopover({ group }: { group: FilterGroup }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          // The visible text is the value, so the name keeps the filter it belongs to.
          aria-label={group.valueLabel ? `${group.label}: ${group.valueLabel}` : undefined}
        >
          {group.valueLabel ?? group.label}
          <ChevronDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={group.label} className="max-h-80 w-64 overflow-y-auto">
        <FilterOptions group={group} onPick={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
