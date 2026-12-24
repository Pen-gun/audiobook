"use client";

import type { AdminBookListItem } from "@audiobook/shared";
import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function BookRowMenu({ book }: { book: AdminBookListItem }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Actions for ${book.title}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/admin/books/${book.id}`}>Edit</Link>
        </DropdownMenuItem>
        {book.status === "PUBLISHED" ? (
          <DropdownMenuItem asChild>
            <Link href={`/books/${book.slug}`} target="_blank" rel="noopener">
              View on site
            </Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
