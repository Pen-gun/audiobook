import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionGate } from "@/features/admin/components/section-gate";
import { requireSection } from "@/features/admin/server/require-section";
import { RolesView } from "@/features/admin-roles/components/roles-view";

export const metadata: Metadata = { title: "Roles · Admin" };

export default async function AdminRolesPage() {
  await requireSection("roles");
  return (
    <SectionGate section="roles">
      <Suspense>
        <RolesView />
      </Suspense>
    </SectionGate>
  );
}
