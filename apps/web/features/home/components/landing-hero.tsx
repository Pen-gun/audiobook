"use client";

import type { BookCard } from "@audiobook/shared";
import Link from "next/link";
import type { MouseEvent } from "react";
import { Container } from "@/components/container";
import { Button } from "@/components/ui/button";
import { CoverCluster } from "./cover-cluster";

export const SIGN_UP_HREF = "/sign-up?returnTo=%2F";

/** Scrolls to the catalogue and moves focus to its first row heading (or the region when it has none). */
function browse(event: MouseEvent) {
  const catalogue = document.getElementById("catalogue");
  if (!catalogue) return;
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  catalogue.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  (catalogue.querySelector<HTMLElement>("h2") ?? catalogue).focus({ preventScroll: true });
}

/** `covers` is empty or exactly four books; the cluster shows only with four. */
export function LandingHero({ covers }: { covers: BookCard[] }) {
  const cluster = covers.length === 4;
  return (
    <Container className="pt-16 pb-12 lg:py-24">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-6">
        <div className={cluster ? "lg:col-span-6" : "lg:col-span-8"}>
          <h1 className="text-display text-balance">
            Great books,
            <br className="hidden md:block" /> read aloud.
          </h1>
          <p className="text-body-lg mt-6 max-w-prose text-muted-foreground">
            Stream classic and new audiobooks for free. Pick up where you left off on any device.
          </p>
          <div className="mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="sm:w-auto">
              <a href="#catalogue" onClick={browse}>
                Browse books
              </a>
            </Button>
            <Button asChild variant="link" size="lg">
              <Link href={SIGN_UP_HREF}>Create free account</Link>
            </Button>
          </div>
          <p className="text-caption mt-6 text-muted-foreground">
            Free to stream · No ads · Picks up where you left off
          </p>
        </div>
        {cluster ? (
          <div className="min-w-0 lg:col-span-5 lg:col-start-8 lg:flex lg:justify-end">
            <CoverCluster books={covers} />
          </div>
        ) : null}
      </div>
    </Container>
  );
}
