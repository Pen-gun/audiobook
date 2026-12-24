"use client";

import { CancelledError, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { onIdentityChange } from "@/features/access-control/api/apply-identity";
import { meQueryFn } from "@/features/access-control/api/use-me";
import type { Me } from "@/lib/api-types";
import { qk } from "@/lib/query-keys";

export type GateReason = "play" | "save" | "bookmark" | "review";

export type GateState =
  | { open: false }
  | { open: true; kind: "signup"; reason: GateReason; returnTo: string }
  | { open: true; kind: "verify"; email: string };

type GateStore = {
  state: GateState;
  /** Element focused when the gate opened; focus returns to it on close. */
  opener: HTMLElement | null;
  openSignup: (reason: GateReason, returnTo: string, opener?: HTMLElement | null) => void;
  openVerify: (email: string, opener?: HTMLElement | null) => void;
  close: () => void;
};

function currentFocus(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const el = document.activeElement;
  return el instanceof HTMLElement && el !== document.body ? el : null;
}

export const useGate = create<GateStore>((set) => ({
  state: { open: false },
  opener: null,
  openSignup: (reason, returnTo, opener = currentFocus()) =>
    set({ opener, state: { open: true, kind: "signup", reason, returnTo } }),
  openVerify: (email, opener = currentFocus()) => set({ opener, state: { open: true, kind: "verify", email } }),
  close: () => set({ state: { open: false }, opener: null }),
}));

// The verify dialog names the previous user's email.
onIdentityChange(() => useGate.getState().close());

/**
 * Returns `requireListener(reason)`. It waits for `me`, resolves `true` when the
 * action may proceed, otherwise opens the sign-up or verify dialog and resolves `false`.
 * Only `play` needs a verified email. An action that can be dropped while it waits passes `isCancelled`:
 * once that is true, nothing opens and no error shows.
 */
export function useRequireListener(): (
  reason: GateReason,
  opts?: { isCancelled?: () => boolean },
) => Promise<boolean> {
  const queryClient = useQueryClient();

  return useCallback(
    async (reason, { isCancelled = () => false } = {}) => {
      const opener = currentFocus();
      // Where the action happened: the user may move on while `me` loads.
      const returnTo = window.location.pathname + window.location.search;
      let me: Me | null;
      try {
        // Play needs a verified email, which may have changed in another tab, so a cached
        // unverified `me` is never trusted: refetch it regardless of staleTime.
        const cached = queryClient.getQueryData<Me | null>(qk.me);
        const recheck = reason === "play" && cached != null && !cached.user.emailVerified;
        me = await queryClient.fetchQuery<Me | null>({
          queryKey: qk.me,
          queryFn: meQueryFn,
          ...(recheck ? { staleTime: 0 } : {}),
        });
      } catch (error) {
        // The user signed out or changed while this waited: the action was the previous user's.
        if (error instanceof CancelledError || isCancelled()) return false;
        toast.error(error instanceof Error ? error.message : "Something went wrong. Try again.");
        return false;
      }
      if (isCancelled()) return false;
      const { openSignup, openVerify } = useGate.getState();
      if (!me) {
        openSignup(reason, returnTo, opener);
        return false;
      }
      if (reason === "play" && !me.user.emailVerified) {
        openVerify(me.user.email, opener);
        return false;
      }
      return true;
    },
    [queryClient],
  );
}
