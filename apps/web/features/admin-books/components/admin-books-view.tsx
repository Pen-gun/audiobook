"use client";

import type { AdminBookListItem, Permissions } from "@audiobook/shared";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo } from "react";
import { EmptyState } from "@/components/states/empty-state";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { Can } from "@/features/access-control/components/can";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { LoadMore } from "@/features/search/components/load-more";
import { SearchField } from "@/features/search/components/search-field";
import { qk } from "@/lib/query-keys";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { canOpenBooks } from "../abilities";
import { useAdminBooks } from "../api/use-admin-books";
import { useAdminBooksParams } from "../hooks/use-admin-books-params";
import { BOOK_STATUSES, STATUS_LABELS } from "../statuses";
import { BooksListMobile, BooksListMobileSkeleton } from "./books-list-mobile";
import { BooksTable, BooksTableSkeleton } from "./books-table";

const ALL = "all";

function CreateActions() {
  return (
    <>
      <Can perm="book:import">
        <Button asChild variant="secondary">
          <Link href="/admin/imports">Import from LibriVox</Link>
        </Button>
      </Can>
      <Can perm="book:create">
        <Button asChild>
          <Link href="/admin/books/new">New book</Link>
        </Button>
      </Can>
    </>
  );
}

/** `permissions` are the server's, used until the live ones have loaded. */
export function AdminBooksView({ permissions }: { permissions: Permissions }) {
  const qc = useQueryClient();
  const live = usePermissions();
  const known = !live.isLoading && qc.getQueryData(qk.permissions) !== undefined;
  return (
    <>
      <AdminPageHeader title="Books" description="Add, edit and publish books." actions={<CreateActions />} />
      {canOpenBooks(known ? live : permissions) ? (
        <BooksList />
      ) : (
        <EmptyState
          title="You can create books, but not open them"
          body="An editor will continue with each book you create."
        />
      )}
    </>
  );
}

function BooksList() {
  const [params, setters] = useAdminBooksParams();
  const list = useAdminBooks(params);
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Each book once: one can move between pages while someone loads more.
  const books = useMemo(() => {
    const byId = new Map<string, AdminBookListItem>();
    for (const page of list.data?.pages ?? []) for (const b of page.items) if (!byId.has(b.id)) byId.set(b.id, b);
    return [...byId.values()];
  }, [list.data]);
  const stale = list.isPlaceholderData;
  const loading = list.isPending || (stale && books.length === 0);
  const busy = list.isFetching || undefined;
  const Rows = isDesktop ? BooksTable : BooksListMobile;

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="md:w-96">
          <SearchField
            q={params.q}
            setQ={setters.setQ}
            placeholder="Search title or author"
            className="h-10 pointer-coarse:h-11"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="book-status">Status</Label>
          <Select
            value={params.status ?? ALL}
            onValueChange={(next) => void setters.setStatus(BOOK_STATUSES.find((s) => s === next) ?? null)}
          >
            <SelectTrigger id="book-status" className="text-small">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value={ALL}>All statuses</SelectItem>
              {BOOK_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {list.isError && !list.data ? (
        <SectionError message="We couldn't load books." onRetry={() => void list.refetch()} />
      ) : loading ? (
        <>
          <div className="hidden md:block">
            <BooksTableSkeleton />
          </div>
          <div className="md:hidden">
            <BooksListMobileSkeleton />
          </div>
        </>
      ) : books.length === 0 ? (
        params.q || params.status ? (
          <EmptyState
            title="No books match"
            body="Try a different search or status."
            action={
              <Button type="button" variant="secondary" onClick={() => void setters.clear()}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No books yet"
            body="Add your first book or import one from LibriVox."
            action={
              <div className="flex flex-wrap justify-center gap-2 empty:hidden">
                <CreateActions />
              </div>
            }
          />
        )
      ) : (
        <>
          <Rows
            books={books}
            aria-busy={busy}
            className={cn("transition-opacity duration-base ease-standard", stale && "opacity-50")}
          />
          {stale ? null : (
            <div className="mt-6">
              <LoadMore query={list} />
            </div>
          )}
        </>
      )}
    </>
  );
}
