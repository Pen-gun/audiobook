import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center outline-none"
    >
      <h1 className="text-h1">Page not found</h1>
      <p className="text-body text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Button asChild className="mt-4">
        <Link href="/">Go to home</Link>
      </Button>
    </main>
  );
}
