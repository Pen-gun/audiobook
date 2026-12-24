import type { AdminBook } from "@audiobook/shared";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSection } from "@/features/admin/server/require-section";
import { BookEditor } from "@/features/admin-books/components/book-editor";
import { ApiError } from "@/lib/api-error";
import { qk } from "@/lib/query-keys";
import { serverFetchApi } from "@/lib/server/fetch-api";

export const metadata: Metadata = { title: "Edit book · Admin" };

export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { me, permissions } = await requireSection("books");
  const { id } = await params;
  const qc = new QueryClient();
  try {
    // The API decides who may read this book: editors of it, and publishers.
    const { book } = await serverFetchApi<{ book: AdminBook }>(`/api/admin/books/${encodeURIComponent(id)}`);
    qc.setQueryData(qk.admin.books.detail(id), book);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) notFound();
    // Anything else: the client fetches again and offers a retry.
  }
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <BookEditor key={id} id={id} access={{ meId: me.user.id, permissions }} />
    </HydrationBoundary>
  );
}
