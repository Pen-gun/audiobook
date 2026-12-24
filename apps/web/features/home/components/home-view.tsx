"use client";

import { useMemo, useState } from "react";
import { Container } from "@/components/container";
import { SectionError } from "@/components/states/section-error";
import { usePlayBook } from "@/features/player/api/use-play-book";
import type { Me } from "@/lib/api-types";
import { useHome } from "../api/use-home";
import { CatalogueRows, CatalogueSkeleton, type PlayControl } from "./catalogue-rows";
import { ClosingBand } from "./closing-band";
import { HomeHero } from "./home-hero";

export function HomeView({ me }: { me: Me | null }) {
  const home = useHome();
  const { playBook, pendingSlug } = usePlayBook();
  const [pressed, setPressed] = useState<{ slug: string; rowId: string } | null>(null);

  const play = useMemo<PlayControl>(
    () => ({
      press(slug, rowId, start) {
        setPressed({ slug, rowId });
        void (start ? playBook({ slug }, start, { resume: true }) : playBook({ slug }));
      },
      isLoading: (slug, rowId) => pendingSlug === slug && pressed?.slug === slug && pressed.rowId === rowId,
    }),
    [playBook, pendingSlug, pressed],
  );

  const data = home.data;
  const variant = me ? "home" : "landing";
  const pending = !data && !home.isError;

  return (
    <>
      <HomeHero me={me} data={data} pending={pending} play={play} />
      {/* A sheet over the bottom 24px of the hero. */}
      <div className="relative -mt-6 rounded-t-3xl bg-background dark:border-t">
        <Container
          id="catalogue"
          tabIndex={-1}
          aria-busy={pending ? true : undefined}
          className={`scroll-mt-20 pt-8 md:pt-12 ${me ? "pb-12 lg:pb-16" : "pb-12 lg:pb-24"}`}
        >
          {data ? (
            <CatalogueRows data={data} variant={variant} play={play} />
          ) : home.isError ? (
            <SectionError message="We couldn't load books." onRetry={() => void home.refetch()} />
          ) : (
            <CatalogueSkeleton />
          )}
        </Container>
      </div>
      {me ? null : <ClosingBand />}
    </>
  );
}
