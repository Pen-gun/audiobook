"use client";

import { useId, useState } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { AdminCard } from "@/features/admin/components/admin-card";
import { useAdminRoles } from "@/features/admin-roles/api/use-admin-roles";
import type { AdminRole, AdminUser } from "@/lib/api-types";
import { useSetUserRoles } from "../api/use-set-user-roles";

function RoleSkeletons() {
  return (
    <div aria-busy className="flex flex-col gap-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-5 w-40" />
      ))}
    </div>
  );
}

function ReadOnlyRoles({ user }: { user: AdminUser }) {
  if (user.roles.length === 0) return <p className="text-small text-muted-foreground">None</p>;
  return (
    <ul className="flex flex-col gap-2">
      {user.roles.map((role) => (
        <li key={role.id} className="text-body">
          {role.name}
        </li>
      ))}
    </ul>
  );
}

type Row = Pick<AdminRole, "id" | "name"> & { isSystem?: boolean };

function RolesForm({ user, roles }: { user: AdminUser; roles: AdminRole[] }) {
  const fieldId = useId();
  const setRoles = useSetUserRoles(user.id);
  // What the admin chose, or null while nothing is changed: then the boxes follow the user as it is refetched.
  const [draft, setDraft] = useState<ReadonlySet<string> | null>(null);

  const held = new Set(user.roles.map((r) => r.id));
  const known = new Set(roles.map((r) => r.id));
  // A role newer than the role list still shows, so saving does not quietly take it away.
  const rows: Row[] = [...roles, ...user.roles.filter((r) => !known.has(r.id))];
  const checked = draft ?? held;
  // Only what is on screen counts: a chosen role that was deleted meanwhile is gone from the list and not sent.
  const dirty = rows.some((r) => checked.has(r.id) !== held.has(r.id));

  function toggle(id: string, on: boolean) {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    setDraft(rows.some((r) => next.has(r.id) !== held.has(r.id)) ? next : null);
  }

  function save() {
    if (setRoles.isPending) return;
    const roleIds = rows.filter((r) => checked.has(r.id)).map((r) => r.id);
    setRoles.mutate(roleIds, { onSuccess: () => setDraft(null) });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <ul className="flex flex-col gap-3">
        {rows.map((role) => {
          const id = `${fieldId}-${role.id}`;
          return (
            <li key={role.id} className="flex items-center gap-3">
              <Checkbox
                id={id}
                checked={checked.has(role.id)}
                disabled={setRoles.isPending}
                onCheckedChange={(value) => toggle(role.id, value === true)}
              />
              <Label htmlFor={id} className="min-w-0 break-words">
                {role.name}
              </Label>
              {role.isSystem ? <span className="text-small text-muted-foreground">Built-in</span> : null}
            </li>
          );
        })}
      </ul>
      <Button type="submit" className="w-full md:w-auto md:self-end" disabled={!dirty} loading={setRoles.isPending}>
        Save roles
      </Button>
    </form>
  );
}

/** The user's roles: checkboxes with `role:manage`, plain names without it. */
export function RolesCard({ user }: { user: AdminUser }) {
  const { isLoading, can } = usePermissions();
  const canManage = can("role:manage");
  const roles = useAdminRoles(canManage);

  return (
    <AdminCard title="Roles">
      {user.isSuperAdmin ? (
        <p className="text-small text-muted-foreground">Super admins have every permission, whatever their roles.</p>
      ) : null}
      {isLoading ? (
        <RoleSkeletons />
      ) : !canManage ? (
        <ReadOnlyRoles user={user} />
      ) : roles.data ? (
        <RolesForm user={user} roles={roles.data} />
      ) : roles.isError ? (
        <SectionError message="We couldn't load roles." onRetry={() => void roles.refetch()} />
      ) : (
        <RoleSkeletons />
      )}
    </AdminCard>
  );
}
