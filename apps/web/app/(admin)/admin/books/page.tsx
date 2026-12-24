import type { Metadata } from "next";
import { requireSection } from "@/features/admin/server/require-section";
import { AdminBooksView } from "@/features/admin-books/components/admin-books-view";

export const metadata: Metadata = { title: "Books · Admin" };

export default async function AdminBooksPage() {
  await requireSection("books");
  return <AdminBooksView />;
}
