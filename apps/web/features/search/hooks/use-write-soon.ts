"use client";

import { useEffect } from "react";
import { useDebounceCallback } from "usehooks-ts";

const TYPING_DELAY_MS = 300;

/** A plain click that is about to open another page in this tab: on a link, or on a table row that acts as one. */
function opensPage(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>("a[href], button, tbody tr") : null;
  if (target === null || target.tagName === "BUTTON") return false;
  return !(target instanceof HTMLAnchorElement) || target.target === "" || target.target === "_self";
}

/**
 * Writes what is typed in a search box to the URL once the typing pauses. Changing the URL cancels a navigation
 * that has not finished, so a write still waiting when a link is followed is dropped: it would undo the click.
 */
export function useWriteSoon(write: (value: string) => void) {
  const writeSoon = useDebounceCallback(write, TYPING_DELAY_MS);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (opensPage(event)) writeSoon.cancel();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [writeSoon]);
  return writeSoon;
}
