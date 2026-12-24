"use client";

import { ArrowLeft } from "lucide-react";
import { useQueryState } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { focusPageHeading } from "@/features/admin/focus-page-heading";
import { cn } from "@/lib/utils";
import { useAdminRoles } from "../api/use-admin-roles";
import { usePermissionsCatalog } from "../api/use-permissions-catalog";
import { DiscardDialog } from "./discard-dialog";
import { RoleEditor } from "./role-editor";
import { RoleList, RoleListSkeleton } from "./role-list";

/** `?role=new` opens the empty editor. Role ids are generated, so none is "new". */
const NEW = "new";

/** Mounted once the role being edited turns out to be deleted: says so and lets go of it. */
function RoleGone({ onGone }: { onGone: () => void }) {
  useEffect(() => {
    toast.error("This role was deleted elsewhere.");
    onGone();
  }, [onGone]);
  return null;
}

/**
 * The role list and the editor beside it (one at a time below `lg`). The URL says which role is wanted. While
 * the open one has unsaved changes, `held` keeps it on screen whatever the URL says (a click, Back), and the
 * difference between the two is what the discard dialog asks about.
 */
export function RolesView() {
  const [wanted, setWanted] = useQueryState("role", { history: "push" });
  const [held, setHeld] = useState<string | null>(null);
  const roles = useAdminRoles(true);
  const catalogue = usePermissionsCatalog();

  const shown = held ?? wanted;
  const role = roles.data?.find((r) => r.id === shown);
  const creating = shown === NEW;
  const open = creating || role !== undefined;

  // The editor that had focus is closed because its role is gone: focus goes to the page heading.
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    focusPageHeading();
  }, [open]);

  const release = useCallback(() => {
    refocus.current = true;
    setHeld(null);
    void setWanted(null, { history: "replace" });
  }, [setWanted]);

  // The role being edited is gone from a refetched list: its edits have nowhere to go.
  const heldGone = held !== null && held !== NEW && roles.data !== undefined && !role;

  const onDirtyChange = useCallback((dirty: boolean) => setHeld(dirty ? shown : null), [shown]);

  return (
    <>
      <AdminPageHeader
        title="Roles"
        description="Choose what each role can do. People get permissions from all their roles."
        actions={
          <Button disabled={!roles.data} onClick={() => void setWanted(NEW)}>
            New role
          </Button>
        }
      />
      {roles.isError && !roles.data ? (
        <SectionError message="We couldn't load roles." onRetry={() => void roles.refetch()} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className={cn("lg:col-span-4", open && "max-lg:hidden")}>
            {roles.data ? (
              <RoleList roles={roles.data} selectedId={role?.id ?? null} onSelect={(id) => void setWanted(id)} />
            ) : (
              <RoleListSkeleton />
            )}
          </div>
          <div className={cn("min-w-0 lg:col-span-8", !open && "max-lg:hidden")}>
            {open ? (
              <>
                <Button variant="link" size="sm" className="mb-2 px-0 lg:hidden" onClick={() => void setWanted(null)}>
                  <ArrowLeft aria-hidden />
                  Roles
                </Button>
                {catalogue.data ? (
                  <RoleEditor
                    key={shown}
                    role={role}
                    catalogue={catalogue.data}
                    onDirtyChange={onDirtyChange}
                    onCreated={(id) => {
                      setHeld(null);
                      void setWanted(id, { history: "replace" });
                    }}
                    onGone={release}
                  />
                ) : catalogue.isError ? (
                  <SectionError message="We couldn't load the permissions." onRetry={() => void catalogue.refetch()} />
                ) : (
                  <Skeleton aria-busy className="h-96 rounded-lg" />
                )}
              </>
            ) : roles.data ? (
              <p className="text-body py-6 text-muted-foreground">Select a role to see what it can do.</p>
            ) : (
              <Skeleton aria-busy className="h-96 rounded-lg" />
            )}
          </div>
        </div>
      )}
      {heldGone ? <RoleGone onGone={release} /> : null}
      <DiscardDialog
        open={held !== null && !heldGone && held !== wanted}
        name={role?.name ?? "New role"}
        onDiscard={() => setHeld(null)}
        onKeep={() => void setWanted(held, { history: "replace" })}
      />
    </>
  );
}
