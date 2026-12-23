"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// Moves focus to #main on client navigation so keyboard and screen-reader users land on the new page.
// Skipped on first load. Only the pathname counts: search-param changes (filters, tabs) keep focus.
// Mounted in the root layout so it also covers pages outside the route groups.
export function FocusMainOnRouteChange() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (previous.current !== null && previous.current !== pathname) {
      document.getElementById("main")?.focus({ preventScroll: true });
    }
    previous.current = pathname;
  }, [pathname]);

  return null;
}
