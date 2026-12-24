import { useId, type ReactNode } from "react";

/** A titled box on an admin detail page; a region named by its heading. */
export function AdminCard({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg border bg-card p-4 md:p-6">
      <h2 id={id} className="text-h3 break-words">
        {title}
      </h2>
      {children}
    </section>
  );
}
