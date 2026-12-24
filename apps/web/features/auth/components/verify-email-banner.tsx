"use client";

import { MailWarning, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { useResendVerification } from "../hooks/use-resend-verification";

/** Per user: in a shared tab the next account must still see its own banner. */
const dismissKey = (userId: string) => `earmark.verifyBanner.dismissed.${userId}`;

const subscribeNever = () => () => {};

function readDismissed(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    return window.sessionStorage.getItem(dismissKey(userId)) === "1";
  } catch {
    return false;
  }
}

function Banner({ email, onDismiss }: { email: string; onDismiss: () => void }) {
  const { send, state } = useResendVerification(email);
  return (
    <div role="region" aria-label="Email verification" className="flex min-h-10 items-center gap-2 bg-muted px-4 py-1 md:px-8">
      <MailWarning className="size-4 shrink-0 text-warning" aria-hidden />
      <p className="text-small">Verify your email to start listening.</p>
      <Button
        variant="link"
        size="sm"
        onClick={() => send()}
        loading={state === "sending"}
        disabled={state === "sent"}
      >
        {state === "sent" ? "Email sent" : "Resend email"}
      </Button>
      <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Dismiss" onClick={onDismiss}>
        <X />
      </Button>
    </div>
  );
}

export function VerifyEmailBanner() {
  const { data, refetch } = useMe();
  const userId = data?.user.id;
  // The server snapshot is `false`, so hydration matches the server render and the stored
  // flag is applied right after. sessionStorage never changes under us, so nothing to subscribe to.
  const storedDismissed = useSyncExternalStore(
    subscribeNever,
    () => readDismissed(userId),
    () => false,
  );
  // In-memory fallback keeps dismiss working when sessionStorage throws.
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const dismissed = storedDismissed || dismissedFor === userId;
  const unverified = !!data && data.user.emailVerified === false;

  // Verifying in another tab never reaches this one, so re-check when the user comes back to it.
  useEffect(() => {
    if (!unverified) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [unverified, refetch]);

  if (!data || !unverified || dismissed) return null;

  const dismiss = () => {
    setDismissedFor(data.user.id);
    try {
      window.sessionStorage.setItem(dismissKey(data.user.id), "1");
    } catch {
      // Storage unavailable (e.g. private mode): in-memory state is enough.
    }
  };
  return <Banner email={data.user.email} onDismiss={dismiss} />;
}
