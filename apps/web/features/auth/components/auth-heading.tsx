"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** `focusOnMount` moves focus to the h1 (for a view that replaces the previous one in place). */
export function AuthHeading({
  title,
  sub,
  focusOnMount = false,
  adornment,
}: {
  title: string;
  sub?: string;
  focusOnMount?: boolean;
  /** Decoration after the title, inside the h1 (e.g. a spinner). Must be aria-hidden. */
  adornment?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  return (
    <div className="flex flex-col gap-2">
      <h1
        ref={ref}
        tabIndex={focusOnMount ? -1 : undefined}
        className={focusOnMount ? "text-h2 outline-none md:text-h1" : "text-h2 md:text-h1"}
      >
        {title}
        {adornment}
      </h1>
      {sub ? <p className="break-words text-body text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
