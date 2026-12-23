import type { ReactNode } from "react";
import type { Permissions } from "@/lib/api-types";
import { AdminSidebar, type AdminShellUser } from "./admin-sidebar";
import { AdminTopbar } from "./admin-topbar";

/** The /admin frame: sidebar from `lg`, top bar below it, content max 1200px. No site navbar, footer or player. */
export function AdminShell({
  user,
  initialPermissions,
  children,
}: {
  user: AdminShellUser;
  initialPermissions: Permissions;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background lg:flex">
      <AdminSidebar user={user} initialPermissions={initialPermissions} />
      <div className="min-w-0 flex-1">
        <AdminTopbar user={user} initialPermissions={initialPermissions} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-6 outline-none lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
