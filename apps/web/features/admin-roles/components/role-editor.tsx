"use client";

import type { PermissionKey } from "@audiobook/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { applyChanges, isOn, NO_CHANGES, withChange, type Changes } from "@/features/admin/changes";
import { AdminCard } from "@/features/admin/components/admin-card";
import { OwnAccessDialog } from "@/features/admin/components/own-access-dialog";
import { hasCode } from "@/features/admin/mutation-helpers";
import type { AdminRole } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { roleWriteKey } from "../api/role-cache";
import { useAdminRoles } from "../api/use-admin-roles";
import { useCreateRole } from "../api/use-create-role";
import { useUpdateRole } from "../api/use-update-role";
import { groupPermissions, type PermissionItem } from "../group-permissions";
import { DeleteRoleDialog } from "./delete-role-dialog";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(50, "Use 50 characters or fewer."),
});
type Values = z.infer<typeof schema>;

type Row = PermissionItem & { missing?: boolean };

function warningFor(item: Row, forEveryone: boolean): string | null {
  if (item.missing) return "This permission no longer exists. Untick it to save.";
  if (item.key !== "role:manage") return null;
  const warning = "People with this permission can give others any permission they have themselves.";
  return forEveryone ? `${warning} Every new account gets this role, so that is everyone who signs up.` : warning;
}

function PermissionRow({
  item,
  checked,
  disabled,
  forEveryone,
  onToggle,
}: {
  item: Row;
  checked: boolean;
  disabled: boolean;
  /** The role is the one every new account gets. */
  forEveryone: boolean;
  onToggle: (on: boolean) => void;
}) {
  const id = useId();
  const warning = checked ? warningFor(item, forEveryone) : null;
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={warning ? `${id}-warning` : undefined}
        onCheckedChange={(value) => onToggle(value === true)}
      />
      <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-4">
        <span className="text-caption font-mono break-all text-muted-foreground sm:w-40">{item.key}</span>
        <Label htmlFor={id} className="min-w-0 font-normal">
          {item.description}
        </Label>
        {warning ? (
          <p id={`${id}-warning`} className="text-caption w-full text-warning">
            {warning}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Edits `role`, or creates one when there is none. The permissions show the role as it is refetched with the
 * admin's own changes on top; a name being edited is left alone. Only what was changed is sent.
 */
export function RoleEditor({
  role,
  catalogue,
  onDirtyChange,
  onCreated,
  onGone,
}: {
  role?: AdminRole;
  catalogue: readonly PermissionItem[];
  onDirtyChange: (dirty: boolean) => void;
  onCreated: (id: string) => void;
  onGone: () => void;
}) {
  const qc = useQueryClient();
  const nameId = useId();
  const me = useMe();
  const own = usePermissions();
  const roles = useAdminRoles(true);
  const create = useCreateRole();
  const update = useUpdateRole(role?.id ?? "");
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [changes, setChanges] = useState<Changes>(NO_CHANGES);
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    setError,
    formState: { errors, isDirty: nameDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: role?.name ?? "" } });
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (role && !nameDirty) reset({ name: role.name });
  }, [role, nameDirty, reset]);

  const current = new Set<string>(role?.permissionKeys);
  const permissionsDirty = [...changes].some(([key, on]) => current.has(key) !== on);
  const isDirty = nameDirty || permissionsDirty;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  // A save can finish after its edits were discarded for another role: it must not move that one.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Keys the role has but the catalogue lacks still get a row: hidden, they would make every save fail.
  const known = new Set(catalogue.map((p) => p.key));
  const missing = [...current]
    .filter((key) => !known.has(key))
    .map((key) => ({ key, description: "Unknown permission" }));
  const groups = groupPermissions(catalogue, missing);
  // The API refuses these. What the role already has can always be unticked, and ticked again.
  const notYours = (key: string) => !own.isLoading && !current.has(key) && !own.can(key as PermissionKey);
  const neverBuiltIn = (key: string) => role?.isSystem === true && key === "role:manage" && !current.has(key);

  /** Saving takes `role:manage` away from the person saving: no other role of theirs gives it. */
  const ownKeys = new Set(me.data?.roles.map((r) => r.key));
  const losesOwnAccess =
    role !== undefined &&
    me.data != null &&
    !me.data.user.isSuperAdmin &&
    ownKeys.has(role.key) &&
    current.has("role:manage") &&
    !isOn(changes, current, "role:manage") &&
    !roles.data?.some((r) => r.id !== role.id && ownKeys.has(r.key) && r.permissionKeys.includes("role:manage"));

  async function save(name: string) {
    // Read from the cache, not `pending`: a second submit can come before the next render.
    if (qc.isMutating({ mutationKey: roleWriteKey(role?.id ?? null) }) > 0) return;
    try {
      if (!role) {
        const permissionKeys = applyChanges([], changes).sort() as PermissionKey[];
        const created = await create.mutateAsync({ name, permissionKeys });
        if (mounted.current) onCreated(created.id);
        return;
      }
      const saved = await update.mutateAsync({
        ...(nameDirty ? { name } : {}),
        ...(permissionsDirty ? { changes } : {}),
      });
      reset({ name: saved.name });
      setChanges(NO_CHANGES);
    } catch (error) {
      // The hooks have toasted everything but ROLE_EXISTS.
      if (hasCode(error, "ROLE_EXISTS")) {
        setError("name", { message: "A role with this name already exists." }, { shouldFocus: true });
      } else if (hasCode(error, "ROLE_NOT_FOUND") && mounted.current) onGone();
    }
  }

  async function onValid({ name }: Values) {
    if (losesOwnAccess) setConfirming(true);
    else await save(name);
  }

  return (
    <AdminCard title={role?.name ?? "New role"}>
      <form noValidate className="flex flex-col gap-6" onSubmit={(event) => void handleSubmit(onValid)(event)}>
        {role?.isSystem ? (
          <FormField id={nameId} label="Name" helper="Built-in roles can't be renamed.">
            {(props) => <Input {...props} value={role.name} disabled readOnly />}
          </FormField>
        ) : (
          <FormField id={nameId} label="Name" error={errors.name?.message}>
            {(props) => <Input autoComplete="off" readOnly={pending} {...props} {...register("name")} />}
          </FormField>
        )}
        {catalogue.some((p) => notYours(p.key)) ? (
          <p className="text-small text-muted-foreground">You can only give permissions you have yourself.</p>
        ) : null}
        {groups.map((group) => (
          <fieldset key={group.label} className="flex min-w-0 flex-col gap-3">
            <legend className="text-label mb-3 text-muted-foreground">{group.label}</legend>
            {group.items.map((item) => (
              <PermissionRow
                key={item.key}
                item={known.has(item.key) ? item : { ...item, missing: true }}
                checked={isOn(changes, current, item.key)}
                disabled={pending || notYours(item.key) || neverBuiltIn(item.key)}
                forEveryone={role?.key === "listener"}
                onToggle={(on) => setChanges(withChange(changes, item.key, on, current))}
              />
            ))}
          </fieldset>
        ))}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          {role && !role.isSystem ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={() => {
                // The dialog names how many people lose the role: read that number again.
                void qc.invalidateQueries({ queryKey: qk.admin.roles });
                setDeleting(true);
              }}
            >
              Delete role
            </Button>
          ) : null}
          <Button type="submit" loading={pending} disabled={role ? !isDirty : false}>
            {role ? "Save changes" : "Create role"}
          </Button>
        </div>
      </form>
      <OwnAccessDialog
        open={confirming}
        onOpenChange={setConfirming}
        confirmLabel="Save changes"
        onConfirm={() => save(getValues("name").trim())}
      />
      {role ? <DeleteRoleDialog role={role} open={deleting} onOpenChange={setDeleting} onGone={onGone} /> : null}
    </AdminCard>
  );
}
