import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { requireSection } from "@/features/admin/server/require-section";

export const metadata: Metadata = { title: "Roles · Admin" };

export default async function AdminRolesPage() {
  await requireSection("roles");
  return <AdminPageHeader title="Roles" />;
}
