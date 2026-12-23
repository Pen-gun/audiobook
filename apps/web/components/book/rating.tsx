import { Star } from "lucide-react";

import { formatCount, formatRating } from "@/lib/format";

export function Rating({ avg, count }: { avg: number; count: number }) {
  if (count === 0) {
    return <span className="text-small text-muted-foreground">No ratings yet</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-small">
      <Star className="size-4 fill-current text-foreground" aria-hidden />
      <span className="font-medium tabular-nums">{formatRating(avg)}</span>
      <span className="text-muted-foreground tabular-nums">({formatCount(count)})</span>
    </span>
  );
}
