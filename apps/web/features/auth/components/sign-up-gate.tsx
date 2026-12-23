"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { authClient } from "@/lib/auth-client";
import { useMediaQuery } from "@/lib/use-media-query";
import { type GateReason, type GateState, useGate } from "../hooks/use-gate";

const TITLES: Record<GateReason, string> = {
  play: "Sign up to start listening",
  save: "Sign up to keep a library",
  bookmark: "Sign up to save bookmarks",
  review: "Sign up to rate this book",
};
const SIGNUP_BODY =
  "Earmark is free. Create an account to play books, pick up where you left off and keep a library.";
type OpenState = Extract<GateState, { open: true }>;
const RESEND_COOLDOWN_MS = 60_000;

function ResendButton({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(false), RESEND_COOLDOWN_MS);
    return () => clearTimeout(t);
  }, [sent]);

  async function resend() {
    setLoading(true);
    try {
      const { error } = await authClient.sendVerificationEmail({ email });
      if (error) toast.error(error.message ?? "Could not send the email. Try again.");
      else setSent(true);
    } catch {
      toast.error("Could not send the email. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button onClick={resend} loading={loading} disabled={sent}>
      {sent ? "Email sent" : "Resend email"}
    </Button>
  );
}

export function SignUpGate() {
  const state = useGate((s) => s.state);
  const close = useGate((s) => s.close);
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Keep the last open state so the dialog does not empty while it animates out.
  const [cached, setCached] = useState<OpenState | null>(null);
  if (state.open && state !== cached) setCached(state);

  let title = "";
  let body = "";
  let actions: React.ReactNode = null;
  if (cached?.kind === "signup") {
    const returnTo = encodeURIComponent(cached.returnTo);
    title = TITLES[cached.reason];
    body = SIGNUP_BODY;
    actions = (
      <>
        <Button asChild size="lg" className="w-full">
          <Link href={`/sign-up?returnTo=${returnTo}`}>Sign up free</Link>
        </Button>
        <Button asChild size="lg" variant="secondary" className="w-full">
          <Link href={`/sign-in?returnTo=${returnTo}`}>Sign in</Link>
        </Button>
      </>
    );
  } else if (cached) {
    title = "Verify your email to listen";
    body = `We sent a link to ${cached.email}. Open it, then come back and press play.`;
    actions = (
      <>
        <ResendButton email={cached.email} />
        <Button variant="ghost" onClick={close}>
          Close
        </Button>
      </>
    );
  }

  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };

  if (isDesktop) {
    return (
      <Dialog open={state.open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{body}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-col">{actions}</DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={state.open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{body}</SheetDescription>
        </SheetHeader>
        <SheetFooter>{actions}</SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
