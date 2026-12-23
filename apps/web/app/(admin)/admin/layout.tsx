import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { allowedSections } from "@/features/admin/sections";
import { safeReturnTo } from "@/lib/return-to";
import { getServerMe, getServerPermissions } from "@/lib/server/session";

/**
 * Admin-capable gate. Signed out (or the API failing, which reads the same) redirects to sign-in;
 * no admin permission renders 404. Each section page then checks its own permission with requireSection.
 * `x-pathname` (set by proxy.ts) is used only for `returnTo`.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await getServerMe();
  if (!me) {
    const raw = (await headers()).get("x-pathname");
    const returnTo = raw ? safeReturnTo(raw) : "/admin";
    redirect(`/sign-in?returnTo=${encodeURIComponent(returnTo === "/" ? "/admin" : returnTo)}`);
  }
  const permissions = await getServerPermissions();
  if (!permissions || allowedSections(permissions).length === 0) notFound();

  return (
    <AdminShell user={me.user} initialPermissions={permissions}>
      {children}
    </AdminShell>
  );
}
