import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ApiError } from "@/lib/api-error";
import type { BookDetail } from "@/lib/api-types";
import { serverFetchApi } from "@/lib/server/fetch-api";

/**
 * The book for this request, fetched once however many times it is asked (metadata and page). 404 renders the
 * not-found page; any other failure throws to the (main) error boundary.
 */
export const getServerBook = cache(async function getServerBook(slug: string): Promise<BookDetail> {
  try {
    return (await serverFetchApi<{ book: BookDetail }>(`/api/books/${encodeURIComponent(slug)}`)).book;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});
