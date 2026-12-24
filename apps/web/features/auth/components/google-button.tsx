"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GOOGLE_FAILED } from "../auth-error";
import { authClient } from "@/lib/auth-client";
import { GOOGLE_AUTH_ENABLED } from "@/lib/env";
import { safeReturnTo } from "@/lib/return-to";

function GoogleG() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

export function GoogleButton({ returnTo }: { returnTo: string }) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  if (!GOOGLE_AUTH_ENABLED) return null;

  async function start() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const { origin } = window.location;
      const target = safeReturnTo(returnTo);
      const carry = target === "/" ? "" : `&returnTo=${encodeURIComponent(target)}`;
      const res = await authClient.signIn.social({
        provider: "google",
        callbackURL: origin + target,
        errorCallbackURL: origin + `/sign-in?error=google${carry}`,
      });
      if (res.error) throw new Error(res.error.message);
      // On success the browser is navigating away; stay pending.
    } catch {
      toast.error(GOOGLE_FAILED);
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Button type="button" variant="secondary" size="lg" className="w-full" loading={pending} onClick={start}>
      <GoogleG />
      Continue with Google
    </Button>
  );
}
