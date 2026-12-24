import { formatCount, formatRating } from "@/lib/format";
import { Stars } from "./stars";

/** The average in heading size, stars, and the count. Hidden when nobody has rated the book. */
export function RatingSummary({ avg, count }: { avg: number; count: number }) {
  if (count === 0) return null;
  return (
    <p className="flex items-center gap-3">
      <span aria-hidden className="text-h2">
        {formatRating(avg)}
      </span>
      <Stars value={avg} />
      <span aria-hidden className="text-small text-muted-foreground tabular-nums">
        {formatCount(count)} {count === 1 ? "rating" : "ratings"}
      </span>
      <span className="sr-only">
        Rated {formatRating(avg)} out of 5 from {formatCount(count)} {count === 1 ? "rating" : "ratings"}
      </span>
    </p>
  );
}
