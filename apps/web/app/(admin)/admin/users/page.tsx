import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { requireSection } from "@/features/admin/server/require-section";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUsersPage() {
  await requireSection("users");
  return <AdminPageHeader title="Users" />;
}
