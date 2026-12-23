"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { authClient } from "@/lib/auth-client";

export type ResendState = "idle" | "sending" | "sent";

const COOLDOWN_MS = 60_000;
const FAILURE_MESSAGE = "Could not send the email. Try again.";

// Keyed by email and kept outside components, so closing and reopening the gate (or moving
// between the banner and the dialog) cannot skip the cooldown.
const useResendStore = create<{ status: Record<string, ResendState> }>(() => ({ status: {} }));
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function setStatus(email: string, next: ResendState) {
  useResendStore.setState((s) => {
    const status = { ...s.status };
    if (next === "idle") delete status[email];
    else status[email] = next;
    return { status };
  });
}

async function sendFor(email: string) {
  if ((useResendStore.getState().status[email] ?? "idle") !== "idle") return;
  setStatus(email, "sending");
  try {
    const { error } = await authClient.sendVerificationEmail({ email });
    if (error) throw new Error(error.message || FAILURE_MESSAGE);
  } catch (error) {
    setStatus(email, "idle");
    toast.error(error instanceof Error && error.message ? error.message : FAILURE_MESSAGE);
    return;
  }
  setStatus(email, "sent");
  clearTimeout(timers.get(email));
  timers.set(
    email,
    setTimeout(() => {
      timers.delete(email);
      setStatus(email, "idle");
    }, COOLDOWN_MS),
  );
}

/** Resends the verification email. `"sent"` lasts 60 s; `send()` only acts from `"idle"`. */
export function useResendVerification(email: string): { send: () => void; state: ResendState } {
  const state = useResendStore((s) => s.status[email] ?? "idle");
  const send = useCallback(() => {
    void sendFor(email);
  }, [email]);
  return { send, state };
}

/** Test helper: clears all cooldown state. */
export function resetResendVerification() {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  useResendStore.setState({ status: {} });
}
