import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionGate } from "@/features/admin/components/section-gate";
import { requireSection } from "@/features/admin/server/require-section";
import { UserDetail } from "@/features/admin-users/components/user-detail";
import { ApiError } from "@/lib/api-error";
import type { AdminUser } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { serverFetchApi } from "@/lib/server/fetch-api";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSection("users");
  const { id } = await params;

  const qc = new QueryClient();
  try {
    const { user } = await serverFetchApi<{ user: AdminUser }>(`/api/admin/users/${encodeURIComponent(id)}`);
    qc.setQueryData(qk.admin.users.detail(id), user);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    // Anything else: the client loads the user itself, and shows the error with a retry.
  }

  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <SectionGate section="users">
        {/* Keyed, so unsaved role choices never carry over to another user. */}
        <UserDetail key={id} id={id} />
      </SectionGate>
    </HydrationBoundary>
  );
}
