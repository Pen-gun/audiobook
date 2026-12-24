"use client";

import { useId, useState } from "react";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { isOn, NO_CHANGES, withChange, type Changes } from "@/features/admin/changes";
import { AdminCard } from "@/features/admin/components/admin-card";
import { OwnAccessDialog } from "@/features/admin/components/own-access-dialog";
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
  const me = useMe();
  const { can } = usePermissions();
  const setRoles = useSetUserRoles(user.id);
  const [changes, setChanges] = useState<Changes>(NO_CHANGES);
  const [confirming, setConfirming] = useState(false);

  const held = new Set(user.roles.map((r) => r.id));
  const known = new Set(roles.map((r) => r.id));
  // A role newer than the role list still shows, so nothing the user has is out of sight.
  const rows: Row[] = [...roles, ...user.roles.filter((r) => !known.has(r.id))];
  // Only what is on screen counts: a ticked role that was deleted meanwhile is gone from the list and not sent.
  const pendingChanges: Changes = new Map(
    rows.flatMap((r) => (changes.has(r.id) && changes.get(r.id) !== held.has(r.id) ? [[r.id, changes.get(r.id)!]] : [])),
  );
  const dirty = pendingChanges.size > 0;
  // The API refuses these. A role the user already has can always be unticked, and ticked again.
  const tooStrong = new Set(roles.filter((r) => !held.has(r.id) && !r.permissionKeys.every(can)).map((r) => r.id));

  const managing = roles.filter((r) => r.permissionKeys.includes("role:manage"));
  const losesOwnAccess =
    me.data?.user.id === user.id &&
    !me.data.user.isSuperAdmin &&
    managing.some((r) => held.has(r.id)) &&
    !managing.some((r) => isOn(changes, held, r.id));

  async function save() {
    if (setRoles.isPending) return;
    try {
      await setRoles.mutateAsync(pendingChanges);
      setChanges(NO_CHANGES);
    } catch {
      // Toasted by the hook. The choices stay.
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (losesOwnAccess) setConfirming(true);
        else void save();
      }}
    >
      {tooStrong.size > 0 ? (
        <p className="text-small text-muted-foreground">You can only give roles whose permissions you have yourself.</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {rows.map((role) => {
          const id = `${fieldId}-${role.id}`;
          return (
            <li key={role.id} className="flex items-center gap-3">
              <Checkbox
                id={id}
                checked={isOn(changes, held, role.id)}
                disabled={setRoles.isPending || tooStrong.has(role.id)}
                onCheckedChange={(value) => setChanges(withChange(changes, role.id, value === true, held))}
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
      <OwnAccessDialog open={confirming} onOpenChange={setConfirming} confirmLabel="Save roles" onConfirm={save} />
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
