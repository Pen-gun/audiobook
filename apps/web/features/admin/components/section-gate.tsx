"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useMe } from "@/features/access-control/api/use-me";
import { usePermissions } from "@/features/access-control/api/use-permissions";
import { useSignedOutRedirect } from "@/features/access-control/api/use-signed-out-redirect";
import { ApiError } from "@/lib/api-error";
import type { Permissions } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";
import { ADMIN_SECTIONS, canSeeSection, firstAllowedSection, type AdminSectionKey } from "../sections";

const isForbidden = (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === "FORBIDDEN";

/**
 * The live half of the section guard (requireSection is the server half). When the signed-in user loses the
 * section while on it, it hides the content and goes to the first section they still have, else home. A
 * FORBIDDEN answer from any request means the cached permissions may be old, so they are read again.
 * When the session ends, the server page is asked again and redirects to sign-in.
 * Permissions that could not be read change nothing: the server page already allowed this visit.
 */
export function SectionGate({ section, children }: { section: AdminSectionKey; children: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const me = useMe();
  const signedOut = useSignedOutRedirect();
  const { isLoading, isSuperAdmin, permissions } = usePermissions();

  const known = !isLoading && qc.getQueryData<Permissions>(qk.permissions) !== undefined;
  const live = { isSuperAdmin, permissions };
  const lost = me.data != null && known && !canSeeSection(ADMIN_SECTIONS.find((s) => s.key === section)!, live);
  const next = lost ? (firstAllowedSection(live) ?? "/") : null;

  useEffect(() => {
    if (next) router.replace(next);
  }, [next, router]);

  useEffect(() => {
    const recheck = (error: unknown) => {
      if (isForbidden(error)) void qc.invalidateQueries({ queryKey: qk.permissions });
    };
    const offQueries = qc.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") recheck(event.action.error);
    });
    const offMutations = qc.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") recheck(event.action.error);
    });
    return () => {
      offQueries();
      offMutations();
    };
  }, [qc]);

  // Signed out (here or in another tab): nothing of the section may stay on screen.
  if (lost || signedOut) return null;
  return children;
}
