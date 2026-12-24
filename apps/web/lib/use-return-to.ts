"use client";

import { usePathname, useSearchParams } from "next/navigation";

/**
 * The current page as a `?returnTo=…` query, for links to the auth pages.
 * It reads the search params, so render its component inside a `<Suspense>`.
 */
export function useReturnTo(): string {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return `?returnTo=${encodeURIComponent(search ? `${pathname}?${search}` : pathname)}`;
}
