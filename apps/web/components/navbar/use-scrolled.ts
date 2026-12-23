"use client";

import { useEffect, useState } from "react";
import { useEventListener } from "usehooks-ts";

/** True once the page has scrolled more than `threshold` px. Always false on the server. */
export function useScrolled(threshold = 8): boolean {
  const [scrolled, setScrolled] = useState(false);
  const update = () => setScrolled(window.scrollY > threshold);

  useEventListener("scroll", update);
  // Pick up a restored scroll position on mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external value (the scroll position) on mount
    setScrolled(window.scrollY > threshold);
  }, [threshold]);

  return scrolled;
}
