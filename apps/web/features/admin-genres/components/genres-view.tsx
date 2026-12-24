"use client";

import { useMemo } from "react";
import { EmptyState } from "@/components/states/empty-state";
import { SectionError } from "@/components/states/section-error";
import { useGenres } from "@/features/genres/api/use-genres";
import { AddGenreForm } from "./add-genre-form";
import { GenresTable } from "./genres-table";

export function GenresView() {
  const genres = useGenres({ all: true });
  // Sorted here, not only by the API, so a row does not jump when the list is refetched after a write.
  const sorted = useMemo(
    () => genres.data && [...genres.data].sort((a, b) => a.name.localeCompare(b.name)),
    [genres.data],
  );
  return (
    <>
      <AddGenreForm />
      <div className="mt-6">
        {genres.isError && !genres.data ? (
          <SectionError message="We couldn't load genres." onRetry={() => void genres.refetch()} />
        ) : genres.data?.length === 0 ? (
          <EmptyState title="No genres yet" body="Add one above to start grouping books." />
        ) : (
          <GenresTable genres={sorted ?? []} loading={!sorted} />
        )}
      </div>
    </>
  );
}
