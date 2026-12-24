"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * For a dialog that is opened by state, not by a `DialogTrigger`: Radix gives focus back only to a trigger, so
 * without one it is lost when the dialog closes. Pass the result to the content's `onCloseAutoFocus`. What had
 * focus when the dialog opened gets it back, unless it is gone or the page has moved focus somewhere itself.
 */
export function useReturnFocus(open: boolean): () => void {
  const opener = useRef<HTMLElement | null>(null);
  // A layout effect, so it runs before anything inside the dialog takes focus.
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [open]);
  return () => {
    const active = document.activeElement;
    if ((active === null || active === document.body) && opener.current?.isConnected) opener.current.focus();
  };
}
