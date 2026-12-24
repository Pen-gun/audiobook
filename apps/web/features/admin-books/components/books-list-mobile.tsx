import type { AdminBookListItem } from "@audiobook/shared";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { StatusBadge } from "@/components/book/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/format";
import { CoverThumb } from "./cover-thumb";

const chapters = (n: number) => `${n} ${n === 1 ? "chapter" : "chapters"}`;

/** The table's phone form: each book is one link to its editor. */
export function BooksListMobile({ books, ...props }: { books: AdminBookListItem[] } & ComponentProps<"ul">) {
  return (
    <ul role="list" aria-label="Books" className="divide-y border-y" {...props}>
      {books.map((book) => (
        <li key={book.id}>
          <Link href={`/admin/books/${book.id}`} className="flex min-h-14 items-center gap-3 py-3 hover:bg-muted/50">
            <CoverThumb title={book.title} coverUrl={book.coverUrl} />
            <span className="min-w-0 flex-1">
              <span title={book.title} className="text-small block truncate font-medium">
                {book.title}
              </span>
              <span className="text-caption mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                <StatusBadge status={book.status} />
                <span>
                  {chapters(book.chapterCount)} · {formatDuration(book.totalDurationSec)}
                </span>
              </span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BooksListMobileSkeleton() {
  return (
    <div aria-hidden className="divide-y border-y">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 py-3">
          <Skeleton className="size-10" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
