"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { applyIdentity } from "@/features/access-control/api/apply-identity";
import { holdProgressSync } from "@/features/player/hooks/use-progress-sync";
import { authClient } from "@/lib/auth-client";
import { leaveTo } from "@/lib/navigation";
import { beginSessionEnd } from "@/lib/session-end";

/**
 * Saves the player's progress while the session still allows it, signs out, clears the cached identity
 * (which also closes the player), then goes home with a full page load so Back cannot show a page
 * rendered for the old user. Failures toast and stay put, with the player still loaded.
 * Calls made while a sign-out is in flight are ignored; the ref guards two synchronous clicks
 * that state alone would miss. `pending` stays true after a success, until the page is gone.
 */
export function useSignOut(): { signOut: () => Promise<void>; pending: boolean } {
  const qc = useQueryClient();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    const resumeSync = await holdProgressSync();
    const resumeSession = beginSessionEnd();
    try {
      const result = await authClient.signOut();
      if (result?.error) throw new Error(result.error.message || "Couldn't sign out");
    } catch (error) {
      resumeSync();
      resumeSession();
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't sign out");
      inFlight.current = false;
      setPending(false);
      return;
    }
    applyIdentity(qc, null);
    leaveTo("/");
  }

  return { signOut, pending };
}
