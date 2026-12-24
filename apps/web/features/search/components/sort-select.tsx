"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SORTS, type Sort } from "../browse-query";

const LABELS: Record<Sort, string> = { relevance: "Relevance", newest: "Newest", top_rated: "Top rated" };

/** Relevance is offered only when there is a query to rank by. */
export function SortSelect({
  value,
  hasQuery,
  onChange,
}: {
  value: Sort;
  hasQuery: boolean;
  onChange: (sort: Sort) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const sort = SORTS.find((s) => s === next);
        if (sort) onChange(sort);
      }}
    >
      <SelectTrigger size="sm" aria-label="Sort" className="border-input text-small pointer-coarse:min-h-11">
        <span aria-hidden className="text-muted-foreground">
          Sort:
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" side="bottom" align="end" className="min-w-(--radix-select-trigger-width)">
        {SORTS.filter((s) => s !== "relevance" || hasQuery).map((s) => (
          <SelectItem key={s} value={s}>
            {LABELS[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
