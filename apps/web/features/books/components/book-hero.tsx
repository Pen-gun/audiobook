import Image from "next/image";
import type { ReactNode } from "react";
import { MetadataStrip } from "@/components/book/metadata-strip";
import { Rating } from "@/components/book/rating";
import type { BookDetail } from "@/lib/api-types";
import { formatDuration } from "@/lib/format";
import { languageName } from "@/lib/languages";
import { GenreLine } from "./genre-line";

function Cover({ book }: { book: BookDetail }) {
  return (
    <div className="mx-auto w-60 lg:mx-0 lg:w-full lg:max-w-[360px]">
      <div className="relative aspect-square overflow-hidden rounded-sm bg-placeholder shadow-cover">
        {book.coverUrl ? (
          <Image src={book.coverUrl} alt="" fill preload sizes="(min-width:1024px) 360px, 240px" className="object-cover" />
        ) : (
          <div data-testid="cover-fallback" aria-hidden className="flex size-full flex-col justify-between gap-2 p-6">
            <span className="text-h2 line-clamp-4 break-words">{book.title}</span>
            <span className="text-small line-clamp-1 text-muted-foreground">{book.authorName}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Cover and the first screen of facts. `actions` holds the primary action and the library toggle. */
export function BookHero({ book, actions }: { book: BookDetail; actions?: ReactNode }) {
  const strip = [
    book.narrator ? { label: "Narrator", value: book.narrator } : null,
    { label: "Length", value: formatDuration(book.totalDurationSec) },
    { label: "Language", value: languageName(book.language) },
    book.publishedYear !== null ? { label: "Released", value: String(book.publishedYear) } : null,
    { label: "Chapters", value: String(book.chapters.length) },
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <>
      <div className="lg:col-span-4">
        <Cover book={book} />
      </div>
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
        <GenreLine genres={book.genres} />
        <h1 className="text-h1 break-words">{book.title}</h1>
        <p className="text-body-lg">
          <span className="text-muted-foreground">by</span> {book.authorName}
        </p>
        {book.narrator ? (
          <p className="text-small">
            <span className="text-muted-foreground">Narrated by</span> {book.narrator}
          </p>
        ) : null}
        <Rating avg={book.ratingAvg} count={book.ratingCount} />
        {actions}
        <div className="mt-4">
          <MetadataStrip items={strip} />
        </div>
      </div>
    </>
  );
}
