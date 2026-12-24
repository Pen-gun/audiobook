import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One bordered panel of the book editor. */
export function EditorCard({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  /** Shown at the end of the title line. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("min-w-0 rounded-lg border bg-card p-6", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
