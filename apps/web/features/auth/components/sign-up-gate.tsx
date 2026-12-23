"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { useMediaQuery } from "@/lib/use-media-query";
import { useResendVerification } from "../hooks/use-resend-verification";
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
function ResendButton({ email }: { email: string }) {
  const { send, state } = useResendVerification(email);
  return (
    <Button onClick={() => send()} loading={state === "sending"} disabled={state === "sent"}>
      {state === "sent" ? "Email sent" : "Resend email"}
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
          <Link href={`/sign-up?returnTo=${returnTo}`} onClick={close}>Sign up free</Link>
        </Button>
        <Button asChild size="lg" variant="secondary" className="w-full">
          <Link href={`/sign-in?returnTo=${returnTo}`} onClick={close}>Sign in</Link>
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

  // Close when the route changes (for example after following the sign-up link and coming back).
  const pathname = usePathname();
  const lastPath = useRef(pathname);
  // A route change moves focus to #main (FocusMainOnRouteChange); do not pull it back to the opener.
  const closedByNavigation = useRef(false);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      closedByNavigation.current = useGate.getState().state.open;
      close();
    }
  }, [pathname, close]);

  // Land focus on the title (not the first button) so a screen reader announces the dialog first.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusTitle = (event: Event) => {
    event.preventDefault();
    titleRef.current?.focus();
  };

  // The gate has no Radix Trigger, so Radix cannot return focus on its own.
  // `close()` clears the store's opener, so keep a copy while the gate is open.
  const opener = useGate((s) => s.opener);
  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (state.open) {
      openerRef.current = opener;
      closedByNavigation.current = false;
    }
  }, [state.open, opener]);
  const returnFocus = (event: Event) => {
    event.preventDefault();
    const target = openerRef.current;
    openerRef.current = null;
    if (closedByNavigation.current) {
      closedByNavigation.current = false;
      return;
    }
    target?.focus();
  };

  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };

  if (isDesktop) {
    return (
      <Dialog open={state.open} onOpenChange={onOpenChange}>
        <DialogContent onOpenAutoFocus={focusTitle} onCloseAutoFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">{title}</DialogTitle>
            <DialogDescription>{body}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-col">{actions}</DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={state.open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" onOpenAutoFocus={focusTitle} onCloseAutoFocus={returnFocus}>
        <SheetHeader>
          <SheetTitle ref={titleRef} tabIndex={-1} className="outline-none">{title}</SheetTitle>
          <SheetDescription>{body}</SheetDescription>
        </SheetHeader>
        <SheetFooter>{actions}</SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
