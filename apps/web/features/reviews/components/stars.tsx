import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Five stars filled to `value`, rounded to the nearest half. Decoration: the caller names the rating. */
export function Stars({ value, className }: { value: number; className?: string }) {
  const half = Math.round(Math.min(Math.max(value, 0), 5) * 2) / 2;
  return (
    <span aria-hidden className={cn("inline-flex gap-0.5", className)}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.min(Math.max(half - i, 0), 1);
        return (
          <span key={i} className="relative inline-block size-4">
            <Star className="absolute inset-0 size-4 text-border" />
            {fill > 0 ? (
              <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className="size-4 fill-current text-foreground" />
              </span>
            ) : null}
          </span>
        );
      })}
    </span>
  );
}
