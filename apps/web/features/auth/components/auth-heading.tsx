"use client";

import { useEffect, useRef } from "react";

/** `focusOnMount` moves focus to the h1 (for a view that replaces the previous one in place). */
export function AuthHeading({
  title,
  sub,
  focusOnMount = false,
}: {
  title: string;
  sub?: string;
  focusOnMount?: boolean;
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
      </h1>
      {sub ? <p className="text-body text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
