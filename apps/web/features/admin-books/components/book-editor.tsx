"use client";

import type { AdminBook, Permissions } from "@audiobook/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { NotFoundContent } from "@/components/states/not-found-content";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { ChapterManager } from "@/features/admin-chapters/components/chapter-manager";
import { ApiError } from "@/lib/api-error";
import { qk } from "@/lib/query-keys";
import { bookAbilities } from "../abilities";
import { useAdminBook } from "../api/use-admin-book";
import { CoverCard } from "./cover-card";
import { DangerZone } from "./danger-zone";
import { DetailsCard } from "./details-card";
import { EditorHeader } from "./editor-header";
import { StatusCard } from "./status-card";

/** Who the server page rendered for. Used until the live session and permissions have loaded. */
export type EditorAccess = { meId: string; permissions: Permissions };
const NONE: Permissions = { isSuperAdmin: false, permissions: [] };

export function BookEditor({ id, access }: { id: string; access: EditorAccess }) {
  const query = useAdminBook(id);
  // Also when a refetch says so: the cached book is not theirs to see any more, or gone.
  if (query.error instanceof ApiError && [403, 404].includes(query.error.status)) return <NotFoundContent />;
  if (query.data) return <Editor book={query.data} access={access} />;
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
  const qc = useQueryClient();
  const me = useMe();
  const live = usePermissions();
  const meId = me.data?.user.id;
  // The server's answer stands in only for the user it was given for, never for one who signed in since.
  const fallback = me.data === undefined || meId === access.meId ? access.permissions : NONE;
  // Settled is not enough: a failed request for them reads as "no permissions".
  const known = !live.isLoading && qc.getQueryData(qk.permissions) !== undefined;
  const abilities = bookAbilities(known ? live : fallback, meId ?? access.meId, book);

  return (
    <>
      <EditorHeader
        title={book.title}
        description={`Added by ${book.owner.name}${
          book.source === "LIBRIVOX" ? ` · Imported from LibriVox #${book.sourceExternalId}` : ""
        }`}
        actions={
          book.status === "PUBLISHED" ? (
            <Button asChild variant="secondary">
              <Link href={`/books/${book.slug}`} target="_blank" rel="noopener">
                View on site
                <ExternalLink aria-hidden />
              </Link>
            </Button>
          ) : null
        }
      />
      {/* The DOM keeps the phone's order. From lg the text cards take 8 columns and the others stack beside them. */}
      <div className="grid gap-6 lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr_auto]">
        <div className="min-w-0 lg:col-span-4 lg:col-start-9 lg:row-start-1">
          <StatusCard book={book} abilities={abilities} />
        </div>
        <div className="min-w-0 lg:col-span-4 lg:col-start-9 lg:row-start-2">
          <CoverCard book={book} canEdit={abilities.canEdit} />
        </div>
        <div className="min-w-0 lg:col-span-8 lg:col-start-1 lg:row-span-3 lg:row-start-1">
          <DetailsCard book={book} canEdit={abilities.canEdit} canPublish={abilities.canPublish} />
        </div>
        <div className="min-w-0 lg:col-span-8 lg:col-start-1 lg:row-start-4">
          <ChapterManager book={book} canEdit={abilities.canEdit} />
        </div>
        <div className="min-w-0 empty:hidden lg:col-span-4 lg:col-start-9 lg:row-start-3">
          <DangerZone book={book} abilities={abilities} />
        </div>
      </div>
    </>
  );
}
