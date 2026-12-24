"use client";

import { useIsMutating } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useQueryState } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SectionError } from "@/components/states/section-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { focusPageHeading } from "@/features/admin/focus-page-heading";
import { UnsavedGuard } from "@/features/admin-books/components/unsaved-guard";
import { cn } from "@/lib/utils";
import { ROLE_WRITES } from "../api/role-cache";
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
 * the open one has unsaved changes, a click on another waits in `next` for the discard dialog, so the history
 * only gets roles that were opened. Back does change the URL: `held` keeps the edited role on screen meanwhile.
 */
export function RolesView() {
  const [wanted, setWanted] = useQueryState("role", { history: "push" });
  const [held, setHeld] = useState<string | null>(null);
  const next = useRef<{ role: string | null } | null>(null);
  const [asking, setAsking] = useState(false);
  if (asking && held === null) setAsking(false);
  const roles = useAdminRoles(true);
  const catalogue = usePermissionsCatalog();
  const saving = useIsMutating({ mutationKey: ROLE_WRITES }) > 0;

  const shown = held ?? wanted;
  const choose = (id: string | null) => {
    if (held === null) return void setWanted(id);
    if (id === held) return;
    next.current = { role: id };
    setAsking(true);
  };
  const role = roles.data?.find((r) => r.id === shown);
  const creating = shown === NEW;
  const open = creating || role !== undefined;

  const loaded = roles.data !== undefined;
  const editorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Set when the editor closes because its role is gone: focus goes to the page heading.
  const refocus = useRef(false);
  // What was open before, undefined until the list has loaded.
  const before = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!loaded) return;
    const previous = before.current;
    before.current = open ? shown : null;
    const gone = refocus.current;
    refocus.current = false;
    if (previous === undefined || previous === before.current) return;
    if (gone && !open) return focusPageHeading();
    // From `lg` the list stays in place, and with it the focus on what was pressed.
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    // One tick later: the discard dialog sets focus itself as it closes.
    setTimeout(() => {
      if (open) {
        const heading = editorRef.current?.querySelector<HTMLElement>("h2");
        if (heading) heading.tabIndex = -1;
        // No heading while the permissions load: the back link then.
        (heading ?? editorRef.current?.querySelector<HTMLElement>("button"))?.focus();
      } else {
        listRef.current?.querySelector<HTMLElement>(`[data-role-id="${CSS.escape(previous ?? "")}"]`)?.focus();
      }
    }, 0);
  }, [loaded, open, shown]);

  // Nothing is unsaved any more (discarded, saved or gone): on to the role that was waiting.
  useEffect(() => {
    const waiting = next.current;
    if (held !== null || !waiting) return;
    next.current = null; // once: a repeat would undo a later click
    void setWanted(waiting.role);
  }, [held, setWanted]);

  // Leaves the role that is gone, unless the URL already asks for another one.
  const release = useCallback(() => {
    refocus.current = true;
    setHeld(null);
    void setWanted((now) => (now === shown ? null : now), { history: "replace" });
  }, [setWanted, shown]);

  // The role being edited is gone from a refetched list: its edits have nowhere to go.
  const heldGone = held !== null && held !== NEW && roles.data !== undefined && !role;

  const onDirtyChange = useCallback((dirty: boolean) => setHeld(dirty ? shown : null), [shown]);

  return (
    <>
      <AdminPageHeader
        title="Roles"
        description="Choose what each role can do. People get permissions from all their roles."
        actions={
          <Button disabled={!roles.data} onClick={() => choose(NEW)}>
            New role
          </Button>
        }
      />
      {roles.isError && !roles.data ? (
        <SectionError message="We couldn't load roles." onRetry={() => void roles.refetch()} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div ref={listRef} className={cn("min-w-0 lg:col-span-4", open && "max-lg:hidden")}>
            {roles.data ? (
              <RoleList roles={roles.data} selectedId={role?.id ?? null} onSelect={choose} />
            ) : (
              <RoleListSkeleton />
            )}
          </div>
          <div ref={editorRef} className={cn("min-w-0 lg:col-span-8", !open && "max-lg:hidden")}>
            {open ? (
              <>
                <Button variant="link" size="sm" className="mb-2 px-0 lg:hidden" onClick={() => choose(null)}>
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
                      // Unless another role was chosen while this one was being created.
                      void setWanted((now) => (now === NEW ? id : now), { history: "replace" });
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
        open={held !== null && !heldGone && (asking || held !== wanted)}
        name={role?.name ?? "New role"}
        saving={saving}
        onDiscard={() => setHeld(null)}
        onKeep={() => {
          next.current = null;
          setAsking(false);
          if (held !== wanted) void setWanted(held, { history: "replace" });
        }}
      />
      <UnsavedGuard when={held !== null && !heldGone} subject="this role" />
    </>
  );
}
