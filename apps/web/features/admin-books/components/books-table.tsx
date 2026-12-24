"use client";

import type { AdminBookListItem } from "@audiobook/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { StatusBadge } from "@/components/book/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDuration } from "@/lib/format";
import { BookRowMenu } from "./book-row-menu";
import { CoverThumb } from "./cover-thumb";

const SKELETONS = 8;

function Frame({ children, ...props }: { children: ReactNode } & ComponentProps<"table">) {
  return (
    <Table {...props}>
      <TableCaption className="sr-only">Books</TableCaption>
      <TableHeader>
        <TableRow className="h-10 hover:bg-transparent">
          <TableHead>
            <span className="sr-only">Cover</span>
          </TableHead>
          <TableHead className="w-full">Title</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Chapters</TableHead>
          <TableHead>Length</TableHead>
          <TableHead>Updated</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}

export function BooksTable({ books, ...props }: { books: AdminBookListItem[] } & ComponentProps<"table">) {
  const router = useRouter();

  /** The whole row opens the editor for a mouse. The title link is the target for everyone else. */
  function open(event: MouseEvent<HTMLTableRowElement>, id: string) {
    const target = event.target as Element;
    // The menu is a portal: its clicks reach this handler through React although they are not in the row.
    if (!event.currentTarget.contains(target) || target.closest("a, button")) return;
    if (window.getSelection()?.toString()) return; // selecting text is not a click on the row
    router.push(`/admin/books/${id}`);
  }

  return (
    <Frame {...props}>
      {books.map((book) => (
        <TableRow key={book.id} className="cursor-pointer" onClick={(e) => open(e, book.id)}>
          <TableCell>
            <CoverThumb title={book.title} coverUrl={book.coverUrl} />
          </TableCell>
          {/* max-w-0 with the column's full width lets a long title truncate instead of widening the table. */}
          <TableCell className="max-w-0">
            <Link
              href={`/admin/books/${book.id}`}
              title={book.title}
              className="block truncate rounded-sm font-medium hover:underline"
            >
              {book.title}
            </Link>
            <span className="block truncate text-muted-foreground">
              {book.authorName}
              {book.source === "LIBRIVOX" ? " · LibriVox" : ""}
            </span>
          </TableCell>
          <TableCell>
            <StatusBadge status={book.status} />
          </TableCell>
          <TableCell className="text-right tabular-nums">{book.chapterCount}</TableCell>
          <TableCell className="tabular-nums">{formatDuration(book.totalDurationSec)}</TableCell>
          <TableCell className="tabular-nums">{formatDate(book.updatedAt)}</TableCell>
          <TableCell>
            <BookRowMenu book={book} />
          </TableCell>
        </TableRow>
      ))}
    </Frame>
  );
}

export function BooksTableSkeleton() {
  return (
    <Frame aria-busy>
      {Array.from({ length: SKELETONS }, (_, i) => (
        <TableRow key={i} aria-hidden>
          <TableCell>
            <Skeleton className="size-10" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-2/3" />
          </TableCell>
          {["w-20", "w-8", "w-16", "w-24", "w-8"].map((width, cell) => (
            <TableCell key={cell}>
              <Skeleton className={`h-4 ${width}`} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </Frame>
  );
}
