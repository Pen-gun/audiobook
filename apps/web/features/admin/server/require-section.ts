import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Me, Permissions } from "@/lib/api-types";
import { safeReturnTo } from "@/lib/return-to";
import { getServerMe, getServerPermissions } from "@/lib/server/session";
import { ADMIN_SECTIONS, canSeeSection, type AdminSectionKey } from "../sections";

/**
 * Guard for admin pages. Signed out redirects to sign-in with returnTo; no access (or a failed
 * permissions fetch, fail closed) renders 404. Reads the path from the `x-pathname` header set by proxy.ts.
 */
export async function requireSection(key: AdminSectionKey): Promise<{ me: Me; permissions: Permissions }> {
  const section = ADMIN_SECTIONS.find((s) => s.key === key);
  if (!section) notFound();

  const me = await getServerMe();
  if (!me) {
    const raw = (await headers()).get("x-pathname");
    const returnTo = raw ? safeReturnTo(raw) : section.href;
    redirect(`/sign-in?returnTo=${encodeURIComponent(returnTo === "/" ? section.href : returnTo)}`);
  }

  const permissions = await getServerPermissions();
  if (!permissions || !canSeeSection(section, permissions)) notFound();
  return { me, permissions };
}
