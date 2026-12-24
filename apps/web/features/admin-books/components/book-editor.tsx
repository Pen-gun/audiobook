"use client";

import type { AdminBook, Permissions } from "@audiobook/shared";
import { NotFoundContent } from "@/components/states/not-found-content";
import { SectionError } from "@/components/states/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { ApiError } from "@/lib/api-error";
import { bookAbilities } from "../abilities";
import { useAdminBook } from "../api/use-admin-book";
import { DetailsCard } from "./details-card";
import { EditorHeader } from "./editor-header";

/** Who the server page rendered for. Used until the live session and permissions have loaded. */
export type EditorAccess = { meId: string; permissions: Permissions };

export function BookEditor({ id, access }: { id: string; access: EditorAccess }) {
  const query = useAdminBook(id);
  if (query.data) return <Editor book={query.data} access={access} />;
  if (query.error instanceof ApiError && [403, 404].includes(query.error.status)) return <NotFoundContent />;
  if (query.isError)
    return (
      <>
        <EditorHeader title="Edit book" />
        <SectionError message="We couldn't load this book." onRetry={() => void query.refetch()} />
      </>
    );
  return (
    <div aria-busy className="space-y-6">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

function Editor({ book, access }: { book: AdminBook; access: EditorAccess }) {
  const me = useMe();
  const live = usePermissions();
  const abilities = live.isLoading
    ? bookAbilities(access.permissions, access.meId, book)
    : bookAbilities(live, me.data?.user.id ?? "", book);

  return (
    <>
      <EditorHeader title={book.title} />
      <DetailsCard book={book} canEdit={abilities.canEdit} />
    </>
  );
}
