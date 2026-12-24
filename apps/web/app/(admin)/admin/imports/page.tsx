import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { SectionGate } from "@/features/admin/components/section-gate";
import { requireSection } from "@/features/admin/server/require-section";
import { ImportsView } from "@/features/admin-imports/components/imports-view";

export const metadata: Metadata = { title: "Imports · Admin" };

export default async function AdminImportsPage() {
  await requireSection("imports");
  return (
    <SectionGate section="imports">
      <AdminPageHeader
        title="Import from LibriVox"
        description="Public-domain audiobooks. Imported books arrive as drafts for you to check and publish."
      />
      <Suspense>
        <ImportsView />
      </Suspense>
    </SectionGate>
  );
}
