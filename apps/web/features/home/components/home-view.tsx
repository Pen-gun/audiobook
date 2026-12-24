"use client";

import { useMemo, useState } from "react";
import { Container } from "@/components/container";
import { SectionError } from "@/components/states/section-error";
import { usePlayBook } from "@/features/player/api/use-play-book";
import type { Me } from "@/lib/api-types";
import { useHome } from "../api/use-home";
import { CatalogueRows, CatalogueSkeleton, type PlayControl } from "./catalogue-rows";
import { ClosingBand } from "./closing-band";
import { HomeGreeting } from "./home-greeting";
import { LandingHero } from "./landing-hero";

export function HomeView({ me }: { me: Me | null }) {
  const home = useHome();
  const { playBook, pendingSlug } = usePlayBook();
  const [pressed, setPressed] = useState<{ slug: string; rowId: string } | null>(null);

  const play = useMemo<PlayControl>(
    () => ({
      press(slug, rowId, start) {
        setPressed({ slug, rowId });
        void (start ? playBook({ slug }, start) : playBook({ slug }));
      },
      isLoading: (slug, rowId) => pendingSlug === slug && pressed?.slug === slug && pressed.rowId === rowId,
    }),
    [playBook, pendingSlug, pressed],
  );

  const data = home.data;
  const variant = me ? "home" : "landing";
  // Only books with a cover can sit in the hero; fewer than four hides the cluster.
  const covers = (data?.newReleases ?? []).filter((book) => book.coverUrl).slice(0, 4);

  return (
    <>
      {me ? <HomeGreeting name={me.user.name} /> : <LandingHero covers={covers.length === 4 ? covers : []} />}
      <Container
        id="catalogue"
        tabIndex={-1}
        aria-busy={!data && !home.isError ? true : undefined}
        className={`scroll-mt-20 outline-none ${me ? "pt-12 pb-12 lg:pb-16" : "pb-12 lg:pb-24"}`}
      >
        {data ? (
          <CatalogueRows data={data} variant={variant} play={play} />
        ) : home.isError ? (
          <SectionError message="We couldn't load books." onRetry={() => void home.refetch()} />
        ) : (
          <CatalogueSkeleton />
        )}
      </Container>
      {me ? null : <ClosingBand />}
    </>
  );
}
