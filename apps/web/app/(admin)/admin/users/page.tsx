import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { SectionGate } from "@/features/admin/components/section-gate";
import { requireSection } from "@/features/admin/server/require-section";
import { UsersView } from "@/features/admin-users/components/users-view";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUsersPage() {
  await requireSection("users");
  return (
    <SectionGate section="users">
      <AdminPageHeader title="Users" description="Find people, change roles and manage access." />
      <Suspense>
        <UsersView />
      </Suspense>
    </SectionGate>
  );
}
