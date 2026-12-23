import Link from "next/link";

import { Button } from "@/components/ui/button";

/** The 404 body. Wrap it in a `<main id="main">` only where no layout already provides one. */
export function NotFoundContent() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-h1">Page not found</h1>
      <p className="text-body text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Button asChild className="mt-4">
        <Link href="/">Go to home</Link>
      </Button>
    </div>
  );
}
