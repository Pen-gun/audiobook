"use client";

import { Check, Plus, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Can } from "@/features/access-control/components/can";
import { useGenres } from "@/features/genres/api/use-genres";
import { MAX_GENRES } from "../to-patch";

const FULL = `You can pick up to ${MAX_GENRES} genres.`;

/** The picked genres as chips, and a popover to pick from all of them. */
export function GenrePicker({
  value,
  onChange,
  known = [],
  disabled = false,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Genres whose names are already loaded with the book, so its chips need no request. */
  known?: { id: string; name: string }[];
  disabled?: boolean;
}) {
  const genres = useGenres({ all: true });
  const id = useId();
  const add = useRef<HTMLButtonElement>(null);
  const full = value.length >= MAX_GENRES;
  // The loaded list wins: a genre may have been renamed since the book was fetched.
  const names = new Map([...known, ...(genres.data ?? [])].map((g) => [g.id, g.name]));

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-small font-medium">
        Genres
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {value.map((genreId) => {
          const name = names.get(genreId) ?? "Unknown genre";
          return (
            <span
              key={genreId}
              className="text-small flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-accent-foreground pointer-coarse:h-11"
            >
              <Check aria-hidden className="size-4" />
              {name}
              {disabled ? null : (
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  className="-mr-1.5 flex size-6 items-center justify-center rounded-full hover:bg-muted pointer-coarse:size-11"
                  onClick={() => {
                    onChange(value.filter((g) => g !== genreId));
                    add.current?.focus(); // this button is about to go away
                  }}
                >
                  <X aria-hidden className="size-4" />
                </button>
              )}
            </span>
          );
        })}
        {disabled ? (
          value.length === 0 ? <span className="text-small text-muted-foreground">None</span> : null
        ) : (
          <Popover>
            <PopoverTrigger asChild>
              <Button ref={add} type="button" variant="secondary" size="sm" aria-label="Add genres">
                <Plus aria-hidden />
                Add
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" aria-label="Genres" className="p-0">
              {full ? (
                <p role="status" className="text-small border-b px-4 py-3 text-muted-foreground">
                  {FULL}
                </p>
              ) : null}
              <div className="max-h-64 overflow-y-auto p-2">
                {genres.isError && !genres.data ? (
                  <div role="alert" className="text-small flex flex-col items-start gap-2 p-2">
                    Couldn&apos;t load genres
                    <Button type="button" variant="secondary" size="sm" onClick={() => void genres.refetch()}>
                      Try again
                    </Button>
                  </div>
                ) : genres.isPending ? (
                  <div className="space-y-2 p-2">
                    <Skeleton className="h-5" />
                    <Skeleton className="h-5" />
                    <Skeleton className="h-5" />
                  </div>
                ) : (
                  genres.data.map((genre) => {
                    const picked = value.includes(genre.id);
                    return (
                      <div key={genre.id} className="flex min-h-9 items-center gap-2 rounded-sm px-2 pointer-coarse:min-h-11">
                        <Checkbox
                          id={`${id}-${genre.id}`}
                          checked={picked}
                          disabled={full && !picked}
                          onCheckedChange={() =>
                            onChange(picked ? value.filter((g) => g !== genre.id) : [...value, genre.id])
                          }
                        />
                        <Label htmlFor={`${id}-${genre.id}`} className="flex-1 font-normal">
                          {genre.name}
                        </Label>
                      </div>
                    );
                  })
                )}
              </div>
              <Can perm="genre:manage">
                <div className="border-t px-4 py-3">
                  <Link
                    href="/admin/genres"
                    target="_blank"
                    rel="noopener"
                    className="text-small text-primary underline-offset-4 hover:underline"
                  >
                    Manage genres
                  </Link>
                </div>
              </Can>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}
