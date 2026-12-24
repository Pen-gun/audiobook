import type { Metadata } from "next";
import { Suspense } from "react";
import { BrowseView } from "@/features/search/components/browse-view";
import { clean, Q_MAX } from "@/features/search/browse-query";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { q } = await searchParams;
  const text = typeof q === "string" ? clean(q, Q_MAX) : null;
  // The layout's template adds "· Earmark".
  return { title: text ? `"${text}" · Browse` : "Browse" };
}

export default function Page() {
  // nuqs reads the URL with useSearchParams, which needs a boundary for the static shell.
  return (
    <Suspense>
      <BrowseView />
    </Suspense>
  );
}
