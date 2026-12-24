import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import type { Shelf } from "../shelves";

const browse = (
  <Button asChild variant="secondary">
    <Link href="/browse">Browse books</Link>
  </Button>
);

const COPY: Record<Shelf, { title: string; body: string; action?: boolean }> = {
  saved: { title: "Your library is empty", body: "Save books to find them here later.", action: true },
  in_progress: { title: "Nothing in progress", body: "Books you start will appear here.", action: true },
  finished: { title: "No finished books yet", body: "Books you finish will appear here." },
};

/** What an empty shelf says. Saved and In progress point to Browse; Finished has nothing to do yet. */
export function LibraryEmpty({ shelf }: { shelf: Shelf }) {
  const { title, body, action } = COPY[shelf];
  return <EmptyState title={title} body={body} action={action ? browse : undefined} />;
}
