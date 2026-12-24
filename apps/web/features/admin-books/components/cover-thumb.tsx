import { BookCover } from "@/components/book/book-cover";

/** The 40px list cover. The title is always next to it, so it is decorative. */
export function CoverThumb({ title, coverUrl }: { title: string; coverUrl: string | null }) {
  return <BookCover book={{ title, authorName: "", coverUrl }} size="thumb" sizes="40px" className="size-10 shrink-0" />;
}
