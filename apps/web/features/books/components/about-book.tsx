"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The description as plain text (newlines start paragraphs), clamped to 6 lines with a Show more toggle. */
export function AboutBook({ description }: { description: string | null }) {
  const bodyId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // Only a description taller than its 6 lines gets the toggle. Measured clamped, re-measured on resize.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!expanded) setOverflows(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [description, expanded]);

  if (!description?.trim()) return null;
  const paragraphs = description.split(/\n+/).filter((p) => p.trim() !== "");

  return (
    <section aria-labelledby={`${bodyId}-title`} className="flex flex-col items-start gap-4">
      <h2 id={`${bodyId}-title`} className="text-h2">
        About this book
      </h2>
      <div
        ref={ref}
        id={bodyId}
        className={cn("text-body flex max-w-[68ch] flex-col gap-3 break-words", !expanded && "line-clamp-6")}
      >
        {paragraphs.map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
      {overflows || expanded ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Show less" : "Show more"}
        </Button>
      ) : null}
    </section>
  );
}
