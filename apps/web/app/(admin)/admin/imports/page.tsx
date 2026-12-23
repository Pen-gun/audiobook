import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { requireSection } from "@/features/admin/server/require-section";

export const metadata: Metadata = { title: "Imports · Admin" };

export default async function AdminImportsPage() {
  await requireSection("imports");
  return <AdminPageHeader title="Imports" />;
}
