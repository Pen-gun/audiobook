"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

// Next 16.5 passes `retry` (re-fetch and re-render); `reset` only clears state.
export default function MainError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-h1">Something went wrong</h1>
      <p className="text-body text-muted-foreground">Try again, or come back in a minute.</p>
      <div className="mt-4 flex gap-3">
        <Button type="button" onClick={() => retry()}>
          Try again
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">Go to home</Link>
        </Button>
      </div>
    </div>
  );
}
