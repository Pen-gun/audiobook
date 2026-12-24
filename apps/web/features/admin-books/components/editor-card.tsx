import { useId, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";

/** One bordered panel of the book editor. */
export function EditorCard({
  title,
  aside,
  className,
  headingRef,
  children,
}: {
  title: string;
  /** For moving focus to the card after the control that had it is gone. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** Shown at the end of the title line. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("min-w-0 rounded-lg border bg-card p-6", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 ref={headingRef} id={id} tabIndex={-1} className="text-h3 rounded-sm">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
