"use client";

import type { PermissionKey } from "@audiobook/shared";
import type { ReactNode } from "react";
import { usePermissions } from "../api/use-permissions";

type Props = {
  perm?: PermissionKey;
  anyOf?: PermissionKey[];
  fallback?: ReactNode;
  children: ReactNode;
};

/**
 * Renders children only when allowed; `fallback` (default nothing) while loading or denied.
 * With neither `perm` nor `anyOf`, children render when the user is signed in.
 */
export function Can({ perm, anyOf, fallback = null, children }: Props) {
  const { isLoading, isSignedIn, can, canAny } = usePermissions();
  if (isLoading) return <>{fallback}</>;
  let allowed = isSignedIn;
  if (perm !== undefined) allowed = can(perm);
  if (anyOf !== undefined) allowed = allowed && canAny(...anyOf);
  return <>{allowed ? children : fallback}</>;
}
