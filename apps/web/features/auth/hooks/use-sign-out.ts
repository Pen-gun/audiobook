"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import { authClient } from "@/lib/auth-client";

/**
 * Signs out, clears the cached identity, then goes home. Failures toast and stay put.
 * Calls made while a sign-out is in flight are ignored; the ref guards two synchronous clicks
 * that state alone would miss.
 */
export function useSignOut(): { signOut: () => Promise<void>; pending: boolean } {
  const qc = useQueryClient();
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      try {
        const result = await authClient.signOut();
        if (result?.error) throw new Error(result.error.message || "Couldn't sign out");
      } catch (error) {
        toast.error(error instanceof Error && error.message ? error.message : "Couldn't sign out");
        return;
      }
      applyIdentity(qc, null);
      router.push("/");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { signOut, pending };
}
