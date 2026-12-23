import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { requireSection } from "@/features/admin/server/require-section";

export const metadata: Metadata = { title: "Books · Admin" };

export default async function AdminBooksPage() {
  await requireSection("books");
  return <AdminPageHeader title="Books" />;
}
