import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSection } from "@/features/admin/server/require-section";
import { canOpenBooks } from "@/features/admin-books/abilities";
import { DetailsCard } from "@/features/admin-books/components/details-card";
import { EditorHeader } from "@/features/admin-books/components/editor-header";

export const metadata: Metadata = { title: "New book · Admin" };

export default async function NewBookPage() {
  // The section also opens for people who only edit or publish.
  const { permissions } = await requireSection("books");
  if (!permissions.isSuperAdmin && !permissions.permissions.includes("book:create")) notFound();
  return (
    <div className="max-w-[720px]">
      <EditorHeader title="New book" />
      <DetailsCard canEdit canOpen={canOpenBooks(permissions)} />
    </div>
  );
}
