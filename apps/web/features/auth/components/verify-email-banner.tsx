"use client";

import { MailWarning, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
import { useResendVerification } from "../hooks/use-resend-verification";

const DISMISS_KEY = "earmark.verifyBanner.dismissed";

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "1";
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
  const { data } = useMe();
  // In-memory fallback keeps dismiss working when sessionStorage throws.
  const [dismissed, setDismissed] = useState(readDismissed);

  if (!data || data.user.emailVerified !== false || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Storage unavailable (e.g. private mode): in-memory state is enough.
    }
  };
  return <Banner email={data.user.email} onDismiss={dismiss} />;
}
