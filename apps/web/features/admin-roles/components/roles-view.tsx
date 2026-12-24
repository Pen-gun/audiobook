"use client";

import { useQueryState } from "nuqs";
import { SectionError } from "@/components/states/section-error";
import { AdminCard } from "@/features/admin/components/admin-card";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { cn } from "@/lib/utils";
import { useAdminRoles } from "../api/use-admin-roles";
import { RoleList, RoleListSkeleton } from "./role-list";

export function RolesView() {
  const [selectedId, setSelectedId] = useQueryState("role", { history: "push" });
  const roles = useAdminRoles(true);
  const role = roles.data?.find((r) => r.id === selectedId);

  return (
    <>
      <AdminPageHeader
        title="Roles"
        description="Choose what each role can do. People get permissions from all their roles."
      />
      {roles.isError && !roles.data ? (
        <SectionError message="We couldn't load roles." onRetry={() => void roles.refetch()} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className={cn("lg:col-span-4", role && "max-lg:hidden")}>
            {roles.data ? (
              <RoleList roles={roles.data} selectedId={role?.id ?? null} onSelect={(id) => void setSelectedId(id)} />
            ) : (
              <RoleListSkeleton />
            )}
          </div>
          <div className={cn("lg:col-span-8", !role && "max-lg:hidden")}>
            {role ? (
              <AdminCard title={role.name}>{null}</AdminCard>
            ) : (
              <p className="text-body py-6 text-muted-foreground">Select a role to see what it can do.</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
