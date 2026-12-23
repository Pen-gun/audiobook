import type { ReactNode } from "react";

export function MetadataStrip({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-y-4 md:flex md:flex-wrap md:gap-y-0">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-col gap-1 px-4 first:pl-0 md:border-l md:border-border md:first:border-l-0"
        >
          <dt className="text-label text-muted-foreground">{item.label}</dt>
          <dd className="text-small">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
