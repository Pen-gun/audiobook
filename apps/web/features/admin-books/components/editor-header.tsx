import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";

/** The way back to the list, then the page header. */
export function EditorHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <>
      <Link
        href="/admin/books"
        className="text-small mb-3 inline-flex items-center gap-1 rounded-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Books
      </Link>
      <AdminPageHeader title={title} description={description} actions={actions} />
    </>
  );
}
