import Link from "next/link";
import { Fragment } from "react";
import type { BookDetail } from "@/lib/api-types";

/** Genre names joined by " · ", each a link to the browse page filtered by it. Hidden when there are none. */
export function GenreLine({ genres }: { genres: BookDetail["genres"] }) {
  if (genres.length === 0) return null;
  return (
    <p className="text-label text-muted-foreground">
      {genres.map((genre, i) => (
        <Fragment key={genre.id}>
          {i > 0 ? <span aria-hidden> · </span> : null}
          <Link
            href={`/browse?genre=${encodeURIComponent(genre.slug)}`}
            className="rounded-sm hover:text-foreground hover:underline"
          >
            {genre.name}
          </Link>
        </Fragment>
      ))}
    </p>
  );
}
