import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { hasCode, toastError } from "@/features/admin/mutation-helpers";
import type { AdminRole } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

export const ROLE_WRITES = ["admin", "roles", "write"];
/** One key per role, null for a new one, so a save is only held back by a save of the same role. */
export const roleWriteKey = (id: string | null) => [...ROLE_WRITES, id ?? "new"];

/** Same order as the API: built-in roles first, then by name. */
const byApiOrder = (a: AdminRole, b: AdminRole) =>
  Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name);

/**
 * Puts a written role into the list. A list request that started before the write is cancelled first: its older
 * answer would land on top.
 */
export async function writeRole(qc: QueryClient, role: AdminRole): Promise<void> {
  await qc.cancelQueries({ queryKey: qk.admin.roles });
  qc.setQueryData<AdminRole[]>(qk.admin.roles, (old) =>
    old && [...old.filter((r) => r.id !== role.id), role].sort(byApiOrder),
  );
  void qc.invalidateQueries({ queryKey: qk.admin.roles });
}

/** After a role changed or went: users show role names, and the caller's own permissions may be different now. */
export function invalidateRoleUses(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: ["admin", "users"] });
  void qc.invalidateQueries({ queryKey: ["admin", "user"] });
  void qc.invalidateQueries({ queryKey: qk.me }); // covers qk.permissions
}

/** Toasts a failed write, and rereads the roles when the failure means the list was out of date. */
export function roleWriteFailed(qc: QueryClient, error: unknown): void {
  if (hasCode(error, "ROLE_NOT_FOUND")) toast.error("This role was deleted elsewhere.");
  else toastError(error);
  if (hasCode(error, "ROLE_NOT_FOUND") || hasCode(error, "SYSTEM_ROLE")) {
    void qc.invalidateQueries({ queryKey: qk.admin.roles });
  }
}
