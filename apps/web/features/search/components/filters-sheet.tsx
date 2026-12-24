"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { FilterOptions, type FilterGroup } from "./filter-options";

/** Phone: every filter in a bottom sheet. Choices apply at once; "Show results" only closes it. */
export function FiltersSheet({ groups }: { groups: FilterGroup[] }) {
  const active = groups.filter((g) => g.value !== null).length;
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="secondary" size="sm">
          <SlidersHorizontal aria-hidden />
          {active > 0 ? `Filters (${active})` : "Filters"}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-lg">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription className="sr-only">Narrow the books by genre, language and length.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-4">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`sheet-${group.id}`} className="space-y-2">
              <h3 id={`sheet-${group.id}`} className="text-small font-medium">
                {group.label}
              </h3>
              <FilterOptions group={group} />
            </section>
          ))}
        </div>
        <SheetFooter className="border-t">
          <SheetClose asChild>
            <Button type="button" className="w-full">
              Show results
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
