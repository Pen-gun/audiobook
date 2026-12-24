"use client";

import { useIsMutating } from "@tanstack/react-query";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { Container } from "@/components/container";
import { SectionError } from "@/components/states/section-error";
import { useMe } from "@/features/access-control/api/use-me";
import { ApiError } from "@/lib/api-error";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadMore } from "@/features/search/components/load-more";
import { ResultsGrid } from "@/features/search/components/results-grid";
import { useLibraryShelf } from "../api/use-library-shelf";
import { SHELVES, uniqueItems, type Shelf } from "../shelves";
import { LibraryEmpty } from "./library-empty";
import { LibraryTile } from "./library-tile";

const TABS: { value: Shelf; label: string }[] = [
  { value: "saved", label: "Saved" },
  { value: "in_progress", label: "In progress" },
  { value: "finished", label: "Finished" },
];

const tabParser = parseAsStringLiteral(SHELVES).withDefault("saved").withOptions({ history: "replace" });

function ShelfPanel({ shelf }: { shelf: Shelf }) {
  const query = useLibraryShelf(shelf);
  const router = useRouter();
  const me = useMe();
  // The session ended while the page was open (another tab, a ban, expiry): retrying can never work, so go and
  // sign in again, back to this tab.
  const sessionEnded = me.data === null || (query.error instanceof ApiError && query.error.status === 401);
  useEffect(() => {
    if (sessionEnded) {
      const here = shelf === "saved" ? "/library" : `/library?tab=${shelf}`;
      router.replace(`/sign-in?returnTo=${encodeURIComponent(here)}`);
    }
  }, [sessionEnded, shelf, router]);
  // A removal in flight shifts the offsets of every page after it: no new page until it has settled and the
  // pages have been read again.
  const removing = useIsMutating({ mutationKey: ["library", "toggle"] }) > 0;
  const items = useMemo(() => uniqueItems(query.data?.pages), [query.data]);
  const byId = useMemo(() => new Map(items.map((item) => [item.book.id, item])), [items]);

  if (sessionEnded) return <ResultsGrid aria-label="Loading your library" aria-busy items={[]} loading />;
  if (query.isError && !query.data) {
    return <SectionError message="We couldn't load your library." onRetry={() => void query.refetch()} />;
  }
  if (query.isPending) return <ResultsGrid aria-label="Loading your library" aria-busy items={[]} loading />;
  // Empty means empty: a page with nothing left of it can still be followed by more.
  if (items.length === 0 && !query.hasNextPage) return <LibraryEmpty shelf={shelf} />;

  return (
    <div className="flex flex-col gap-8">
      <ResultsGrid
        aria-label={TABS.find((t) => t.value === shelf)?.label}
        items={items.map((item) => item.book)}
        loading={false}
        renderTile={(book) => <LibraryTile item={byId.get(book.id)!} shelf={shelf} />}
      />
      <LoadMore query={{ ...query, isFetching: query.isFetching || removing }} />
    </div>
  );
}

export function LibraryView() {
  const [tab, setTab] = useQueryState("tab", tabParser);

  return (
    <Container className="pt-8 pb-12 md:pt-12 lg:pb-16">
      <h1 id="library-title" tabIndex={-1} className="text-h1 outline-none">
        Your library
      </h1>
      <Tabs value={tab} onValueChange={(next) => void setTab(next as Shelf)} className="mt-6 gap-6">
        <TabsList variant="line" className="w-full justify-start gap-6 border-b border-border md:w-fit md:gap-8">
          {TABS.map(({ value, label }) => (
            <TabsTrigger key={value} value={value} className="flex-1 md:flex-none">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab} tabIndex={-1}>
          <ShelfPanel key={tab} shelf={tab} />
        </TabsContent>
      </Tabs>
    </Container>
  );
}
