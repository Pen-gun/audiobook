"use client";

import type { PermissionKey } from "@audiobook/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminCard } from "@/features/admin/components/admin-card";
import { hasCode } from "@/features/admin/mutation-helpers";
import type { AdminRole } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { useCreateRole } from "../api/use-create-role";
import { useUpdateRole } from "../api/use-update-role";
import { groupPermissions, type PermissionItem } from "../group-permissions";
import { DeleteRoleDialog } from "./delete-role-dialog";

// Not roleBody from @audiobook/shared: it rejects permission keys this build does not know, and those must be
// kept. (Its runtime also stays out of the client bundle.) The API validates the keys.
const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(50, "Use 50 characters or fewer."),
  permissionKeys: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

/** Sorted, so ticking and unticking a box ends up equal to the start. */
const toValues = (role?: AdminRole): Values => ({
  name: role?.name ?? "",
  permissionKeys: [...(role?.permissionKeys ?? [])].sort(),
});

function PermissionRow({
  item,
  checked,
  disabled,
  onToggle,
}: {
  item: PermissionItem;
  checked: boolean;
  disabled: boolean;
  onToggle: (on: boolean) => void;
}) {
  const id = useId();
  const warn = item.key === "role:manage" && checked;
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={warn ? `${id}-warning` : undefined}
        onCheckedChange={(value) => onToggle(value === true)}
      />
      <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-4">
        <span className="text-caption font-mono break-all text-muted-foreground sm:w-40">{item.key}</span>
        <Label htmlFor={id} className="min-w-0 font-normal">
          {item.description}
        </Label>
        {warn ? (
          <p id={`${id}-warning`} className="text-caption w-full text-warning">
            People with this permission can give themselves any permission.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Edits `role`, or creates one when there is none. While nothing is changed the form follows the role as it is
 * refetched; from the first edit it keeps what the admin entered until it is saved or discarded.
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
  const create = useCreateRole();
  const update = useUpdateRole(role?.id ?? "");
  const [deleting, setDeleting] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(role) });
  const keys = useWatch({ control, name: "permissionKeys" });
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (role && !isDirty) reset(toValues(role));
  }, [role, isDirty, reset]);

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  // A save can finish after its edits were discarded for another role: it must not move that one.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The role's own keys that the catalogue lacks still get a row, so they are visible and sent back.
  const known = new Set(catalogue.map((p) => p.key));
  const extra = (role?.permissionKeys ?? [])
    .filter((key) => !known.has(key))
    .map((key) => ({ key, description: "Unknown permission" }));
  const groups = groupPermissions([...catalogue, ...extra]);

  function toggle(key: string, on: boolean) {
    const next = on ? [...keys, key] : keys.filter((k) => k !== key);
    setValue("permissionKeys", next.sort(), { shouldDirty: true });
  }

  async function onValid(values: Values) {
    // Read from the cache, not `pending`: a second submit can come before the next render.
    if (qc.isMutating({ mutationKey: ["admin", "roles", "write"] }) > 0) return;
    const permissionKeys = values.permissionKeys as PermissionKey[];
    try {
      if (!role) {
        const created = await create.mutateAsync({ name: values.name, permissionKeys });
        if (mounted.current) onCreated(created.id);
        return;
      }
      const saved = await update.mutateAsync(role.isSystem ? { permissionKeys } : { name: values.name, permissionKeys });
      reset(toValues(saved));
    } catch (error) {
      // The hooks have toasted everything but ROLE_EXISTS.
      if (hasCode(error, "ROLE_EXISTS")) setError("name", { message: "A role with this name already exists." });
      else if (hasCode(error, "ROLE_NOT_FOUND") && mounted.current) onGone();
    }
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
        {groups.map((group) => (
          <fieldset key={group.label} className="flex min-w-0 flex-col gap-3">
            <legend className="text-label mb-3 text-muted-foreground">{group.label}</legend>
            {group.items.map((item) => (
              <PermissionRow
                key={item.key}
                item={item}
                checked={keys.includes(item.key)}
                disabled={pending}
                onToggle={(on) => toggle(item.key, on)}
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
      {role ? <DeleteRoleDialog role={role} open={deleting} onOpenChange={setDeleting} onGone={onGone} /> : null}
    </AdminCard>
  );
}
