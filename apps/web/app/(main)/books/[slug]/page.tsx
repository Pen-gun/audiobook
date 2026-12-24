import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { BookView } from "@/features/books/components/book-view";
import { getServerBook } from "@/features/books/server/get-book";
import { qk } from "@/lib/query-keys";
import { getServerMe } from "@/lib/server/session";

type Props = { params: Promise<{ slug: string }> };

const DESCRIPTION_MAX = 160;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const book = await getServerBook(slug);
  const description = book.description?.trim()
    ? book.description.trim().slice(0, DESCRIPTION_MAX)
    : `Listen to ${book.title} by ${book.authorName} on Earmark.`;
  return {
    // The layout's template adds "· Earmark".
    title: `${book.title} by ${book.authorName}`,
    description,
    openGraph: {
      title: `${book.title} by ${book.authorName} · Earmark`,
      description,
      ...(book.coverUrl ? { images: [book.coverUrl] } : {}),
    },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  // The book is fetched once per request (React cache), shared with generateMetadata. The session check runs
  // alongside it and never fails the page.
  const [book, me] = await Promise.all([getServerBook(slug), getServerMe()]);
  const qc = new QueryClient();
  qc.setQueryData(qk.books.detail(slug), book);
  if (me) qc.setQueryData(qk.me, me);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <BookView slug={slug} />
    </HydrationBoundary>
  );
}
