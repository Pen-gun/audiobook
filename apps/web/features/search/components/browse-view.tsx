"use client";

import { useMemo } from "react";
import { BookTile } from "@/components/book/book-tile";
import { Container } from "@/components/container";
import { EmptyState } from "@/components/states/empty-state";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { usePlayBook } from "@/features/player/api/use-play-book";
import { cn } from "@/lib/utils";
import { useBookSearch } from "../api/use-book-search";
import { effectiveSort } from "../browse-query";
import { useBrowseParams } from "../hooks/use-browse-params";
import { ActiveFilters } from "./active-filters";
import { useFilterGroups } from "./filter-options";
import { FilterPopover } from "./filter-popover";
import { FiltersSheet } from "./filters-sheet";
import { LoadMore } from "./load-more";
import { ResultsGrid, uniqueBooks } from "./results-grid";
import { SearchField } from "./search-field";
import { SortSelect } from "./sort-select";

export function BrowseView() {
  const [params, setters] = useBrowseParams();
  const search = useBookSearch(params);
  const groups = useFilterGroups(params, setters);
  const { playBook, pendingSlug } = usePlayBook();

  const books = useMemo(() => uniqueBooks(search.data?.pages), [search.data]);
  const filtered = Boolean(params.q || params.genre || params.language || params.length);
  // Showing the previous search's books while the new one loads.
  const stale = search.isPlaceholderData;
  const firstLoad = search.isPending || (stale && books.length === 0);
  const failed = search.isError && !search.data;

  return (
    <Container className="pt-8 pb-12 md:pt-12 lg:pb-16">
      <h1 className="text-h1">Browse</h1>
      <div className="mt-6">
        <SearchField q={params.q} setQ={setters.setQ} />
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            {groups.map((group) => (
              <FilterPopover key={group.id} group={group} />
            ))}
          </div>
          <div className="md:hidden">
            <FiltersSheet groups={groups} />
          </div>
        </div>
        <SortSelect value={effectiveSort(params)} hasQuery={Boolean(params.q)} onChange={(sort) => void setters.setSort(sort)} />
      </div>

      <div className="mt-4 empty:hidden">
        <ActiveFilters q={params.q} groups={groups} onClearAll={() => void setters.clearAll()} />
      </div>

      {/* Heard once per finished load: empty while a new search loads, so the same text is announced again afterwards. A background refetch of the same results leaves it alone. */}
      <p role="status" className="sr-only">
        {stale || firstLoad || books.length === 0 ? "" : `${books.length} ${books.length === 1 ? "book" : "books"} shown`}
      </p>

      <div className="mt-6">
        {failed ? (
          <SectionError message="We couldn't load results." onRetry={() => void search.refetch()} />
        ) : !firstLoad && books.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No books match"
              body="Try a different search or remove a filter."
              action={
                <Button type="button" variant="secondary" onClick={() => void setters.clearAll()}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState title="No books yet" body="Books will appear here as soon as they're published." />
          )
        ) : (
          <>
            <ResultsGrid
              aria-label="Search results"
              aria-busy={stale || firstLoad || undefined}
              className={cn("transition-opacity duration-base ease-standard", stale && "opacity-50")}
              items={books}
              loading={firstLoad}
              renderTile={(book) => (
                <BookTile
                  size="grid"
                  book={book}
                  playLoading={pendingSlug === book.slug}
                  onPlay={() => void playBook({ slug: book.slug })}
                />
              )}
            />
            {firstLoad || stale ? null : (
              <div className="mt-8">
                <LoadMore query={search} />
              </div>
            )}
          </>
        )}
      </div>
    </Container>
  );
}
