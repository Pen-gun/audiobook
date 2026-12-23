"use client";

import { useQuery } from "@tanstack/react-query";
import type { PermissionKey } from "@audiobook/shared";
import { qk } from "@/lib/query-keys";
import { client } from "@/lib/rpc";
import { unwrap } from "@/lib/unwrap";
import { useMe } from "./use-me";

const NONE: PermissionKey[] = [];

export function usePermissions() {
  const me = useMe();
  const signedIn = !!me.data;
  const perms = useQuery({
    queryKey: qk.permissions,
    queryFn: () => unwrap(client.api.me.permissions.$get()),
    enabled: signedIn,
  });

  const isSuperAdmin = signedIn && (perms.data?.isSuperAdmin ?? false);
  const permissions = (signedIn ? (perms.data?.permissions as PermissionKey[] | undefined) : undefined) ?? NONE;
  const can = (key: PermissionKey) => isSuperAdmin || permissions.includes(key);
  const canAny = (...keys: PermissionKey[]) => keys.some(can);

  return {
    // Loading until /me settles and, when signed in, until permissions settle too.
    isLoading: me.isPending || (signedIn && perms.isPending),
    isSignedIn: signedIn,
    isSuperAdmin,
    permissions,
    can,
    canAny,
  };
}
