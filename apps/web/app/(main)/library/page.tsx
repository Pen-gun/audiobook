import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignedInOnly } from "@/features/access-control/components/signed-in-only";
import { LibraryView } from "@/features/library/components/library-view";
import { SHELVES } from "@/features/library/shelves";
import { qk } from "@/lib/query-keys";
import { getServerMe } from "@/lib/server/session";

export const metadata: Metadata = { title: "Library" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const me = await getServerMe();
  if (!me) {
    // Back to the same tab after signing in. Only a known tab is carried over.
    const { tab } = await searchParams;
    const known = typeof tab === "string" && (SHELVES as readonly string[]).includes(tab);
    redirect(`/sign-in?returnTo=${encodeURIComponent(known ? `/library?tab=${tab}` : "/library")}`);
  }
  const qc = new QueryClient();
  qc.setQueryData(qk.me, me);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      {/* nuqs reads the URL with useSearchParams, which needs a boundary for the static shell. */}
      <Suspense>
        <SignedInOnly>
          <LibraryView />
        </SignedInOnly>
      </Suspense>
    </HydrationBoundary>
  );
}
