import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { SectionGate } from "@/features/admin/components/section-gate";
import { requireSection } from "@/features/admin/server/require-section";
import { GenresView } from "@/features/admin-genres/components/genres-view";

export const metadata: Metadata = { title: "Genres · Admin" };

export default async function AdminGenresPage() {
  await requireSection("genres");
  return (
    <SectionGate section="genres">
      <AdminPageHeader title="Genres" description="Genres group books on the home page and in Browse." />
      <GenresView />
    </SectionGate>
  );
}
