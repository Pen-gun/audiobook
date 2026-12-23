import { notFound, redirect } from "next/navigation";
import { firstAllowedSection } from "@/features/admin/sections";
import { getServerPermissions } from "@/lib/server/session";

export default async function AdminIndexPage() {
  const permissions = await getServerPermissions();
  const href = permissions ? firstAllowedSection(permissions) : null;
  if (!href) notFound();
  redirect(href);
}
