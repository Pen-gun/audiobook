"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { create } from "zustand";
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
  openSignup: (reason: GateReason, returnTo: string) => void;
  openVerify: (email: string) => void;
  close: () => void;
};

export const useGate = create<GateStore>((set) => ({
  state: { open: false },
  openSignup: (reason, returnTo) => set({ state: { open: true, kind: "signup", reason, returnTo } }),
  openVerify: (email) => set({ state: { open: true, kind: "verify", email } }),
  close: () => set({ state: { open: false } }),
}));

/**
 * Returns `requireListener(reason)`. It waits for `me`, resolves `true` when the
 * action may proceed, otherwise opens the sign-up or verify dialog and resolves `false`.
 * Only `play` needs a verified email.
 */
export function useRequireListener(): (reason: GateReason) => Promise<boolean> {
  const queryClient = useQueryClient();

  return useCallback(
    async (reason) => {
      let me: Me | null;
      try {
        me = await queryClient.fetchQuery<Me | null>({ queryKey: qk.me, queryFn: meQueryFn });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Something went wrong. Try again.");
        return false;
      }
      const { openSignup, openVerify } = useGate.getState();
      if (!me) {
        openSignup(reason, window.location.pathname + window.location.search);
        return false;
      }
      if (reason === "play" && !me.user.emailVerified) {
        openVerify(me.user.email);
        return false;
      }
      return true;
    },
    [queryClient],
  );
}
