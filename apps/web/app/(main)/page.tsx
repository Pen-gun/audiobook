import { HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { HomeView } from "@/features/home/components/home-view";
import type { HomeData } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { prefetchDehydrated } from "@/lib/server/prefetch";
import { getServerMe } from "@/lib/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const me = await getServerMe();
  // The landing title carries its own brand, so it skips the "· Earmark" template.
  return me ? { title: "Home" } : { title: { absolute: "Earmark · Audiobooks, free to stream." } };
}

export default async function Page() {
  const me = await getServerMe();
  const state = await prefetchDehydrated<HomeData>(qk.home, "/api/home");
  return (
    <HydrationBoundary state={state}>
      <HomeView me={me} />
    </HydrationBoundary>
  );
}
