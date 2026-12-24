"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useGenres } from "@/features/genres/api/use-genres";
import { LANGUAGE_CODES, LANGUAGES } from "@/lib/languages";
import { LENGTHS, type BrowseParams } from "../browse-query";
import type { BrowseSetters } from "../hooks/use-browse-params";

const LENGTH_LABELS = { short: "Under 3 hours", medium: "3 to 10 hours", long: "Over 10 hours" } as const;

type Option = { value: string; label: string; count?: number };

/** One filter, as the desktop popovers and the phone sheet both show it. */
export type FilterGroup = {
  id: "genre" | "language" | "length";
  label: string;
  anyLabel: string;
  /** The URL value, or null for "any". */
  value: string | null;
  /** What names the current value: the option's label, or the raw value when no option has it (a stale link). */
  valueLabel: string | null;
  options: Option[];
  status: "ready" | "loading" | "error";
  errorMessage?: string;
  retry?: () => void;
  set: (value: string | null) => void;
};

/** The three filters with their options and setters, so the popovers and the sheet cannot drift apart. */
export function useFilterGroups(params: BrowseParams, setters: BrowseSetters): FilterGroup[] {
  const { data: genreData, isError, isPending, refetch } = useGenres();
  const { setGenre, setLanguage, setLength } = setters;
  const { genre, language, length } = params;

  return useMemo(() => {
    const genreOptions = (genreData ?? []).map((g) => ({ value: g.slug, label: g.name, count: g.bookCount }));
    const languageOptions = LANGUAGES.map((l) => ({ value: l.code, label: l.name }));
    const lengthOptions = LENGTHS.map((value) => ({ value, label: LENGTH_LABELS[value] }));
    const labelOf = (options: Option[], value: string | null) =>
      value === null ? null : (options.find((o) => o.value === value)?.label ?? value);

    return [
      {
        id: "genre",
        label: "Genre",
        anyLabel: "Any genre",
        value: genre,
        valueLabel: labelOf(genreOptions, genre),
        options: genreOptions,
        status: isError ? "error" : isPending ? "loading" : "ready",
        errorMessage: "Couldn't load genres",
        retry: () => void refetch(),
        set: setGenre,
      },
      {
        id: "language",
        label: "Language",
        anyLabel: "Any language",
        value: language,
        valueLabel: labelOf(languageOptions, language),
        options: languageOptions,
        status: "ready",
        set: (v) => void setLanguage(LANGUAGE_CODES.find((c) => c === v) ?? null),
      },
      {
        id: "length",
        label: "Length",
        anyLabel: "Any length",
        value: length,
        valueLabel: labelOf(lengthOptions, length),
        options: lengthOptions,
        status: "ready",
        set: (v) => void setLength(LENGTHS.find((l) => l === v) ?? null),
      },
    ];
  }, [genreData, isError, isPending, refetch, genre, language, length, setGenre, setLanguage, setLength]);
}

/** The radio list for one filter. `onPick` runs after a choice (the popover closes itself with it). */
export function FilterOptions({ group, onPick }: { group: FilterGroup; onPick?: () => void }) {
  if (group.status === "loading") {
    return (
      <div aria-hidden className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </div>
    );
  }
  if (group.status === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-small text-destructive">{group.errorMessage}</p>
        <Button type="button" variant="secondary" size="sm" onClick={group.retry}>
          Try again
        </Button>
      </div>
    );
  }
  const options: Option[] = [{ value: "", label: group.anyLabel }, ...group.options];
  return (
    <RadioGroup
      aria-label={group.label}
      value={group.value ?? ""}
      onValueChange={(value) => {
        group.set(value || null);
        onPick?.();
      }}
      className="gap-1"
    >
      {options.map((option) => {
        const id = `filter-${group.id}-${option.value || "any"}`;
        return (
          <div key={option.value} className="flex items-center gap-3">
            <RadioGroupItem id={id} value={option.value} />
            <Label htmlFor={id} className="min-h-8 flex-1 cursor-pointer justify-between pointer-coarse:min-h-11">
              {option.label}
              {option.count === undefined ? null : (
                <span className="text-caption font-normal text-muted-foreground">{option.count}</span>
              )}
            </Label>
          </div>
        );
      })}
    </RadioGroup>
  );
}
