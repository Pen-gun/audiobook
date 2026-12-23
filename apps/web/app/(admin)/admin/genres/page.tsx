import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { requireSection } from "@/features/admin/server/require-section";

export const metadata: Metadata = { title: "Genres · Admin" };

export default async function AdminGenresPage() {
  await requireSection("genres");
  return <AdminPageHeader title="Genres" />;
}
