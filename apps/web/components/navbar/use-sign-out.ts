"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { refreshAuthState } from "@/features/access-control/api/refresh-auth-state";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";

/** Signs out, clears the cached identity, then goes home. Failures toast and stay put. */
export function useSignOut() {
  const qc = useQueryClient();
  const router = useRouter();

  return async function signOut() {
    try {
      const result = await authClient.signOut();
      if (result?.error) throw new Error(result.error.message || "Couldn't sign out");
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't sign out");
      return;
    }
    // Drop the cached user first so the navbar doesn't flash the old avatar during the refetch.
    qc.setQueryData(qk.me, null);
    qc.removeQueries({ queryKey: qk.permissions });
    await refreshAuthState(qc);
    router.push("/");
  };
}
