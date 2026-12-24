"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { refreshAuthState } from "@/features/access-control/api/refresh-auth-state";
import { meQueryFn, useMe } from "@/features/access-control/api/use-me";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { useResendVerification } from "../hooks/use-resend-verification";
import { verifyViewFor, type VerifyView } from "../verify-state";
import { AuthHeading } from "./auth-heading";

const EXPIRED_BODY = "Verification links work once and expire after a while. Send yourself a new one.";
const INCOMPLETE_BODY = "Open the link from your email again, or send yourself a new one.";
const ALREADY_VERIFIED_BODY = "Your email is already verified.";

function StartListening() {
  return (
    <Button asChild size="lg" className="w-full">
      <Link href="/">Start listening</Link>
    </Button>
  );
}

function ResendButton({ email }: { email: string }) {
  const { send, state } = useResendVerification(email);
  return (
    <Button
      size="lg"
      className="w-full"
      onClick={send}
      loading={state === "sending"}
      disabled={state === "sent"}
    >
      {state === "sent" ? "Email sent" : "Send a new link"}
    </Button>
  );
}

/** The expired and incomplete views: the action depends on who is looking. */
function Recovery({ title, body, focus }: { title: string; body: string; focus: boolean }) {
  const { data: me, isPending } = useMe();
  const verified = !!me && me.user.emailVerified;
  return (
    <div className="flex flex-col gap-6">
      <AuthHeading focusOnMount={focus} title={title} sub={verified ? ALREADY_VERIFIED_BODY : body} />
      {isPending ? null : verified ? (
        <StartListening />
      ) : me ? (
        <ResendButton email={me.user.email} />
      ) : (
        <Button asChild size="lg" className="w-full">
          <Link href="/sign-in?returnTo=%2F">Sign in</Link>
        </Button>
      )}
    </div>
  );
}

export function VerifyEmailView({ token }: { token?: string }) {
  const qc = useQueryClient();
  const [result, setResult] = useState<{ token: string; view: VerifyView } | null>(null);
  const started = useRef<string | undefined>(undefined);
  const current = useRef(token);
  const busy = useRef(false);

  async function verify(forToken: string) {
    busy.current = true;
    let view: VerifyView;
    try {
      const outcome = await authClient.verifyEmail({ query: { token: forToken } });
      view = verifyViewFor(outcome);
    } catch {
      view = verifyViewFor("throw");
    }
    if (current.current !== forToken) return; // a newer token took over; drop this result
    if (view === "success") {
      try {
        await refreshAuthState(qc);
        qc.setQueryData(qk.me, await meQueryFn());
      } catch {
        // best effort: the email is verified either way
      }
      if (current.current !== forToken) return;
    }
    busy.current = false;
    setResult({ token: forToken, view });
  }

  // Once per token. No cleanup flag: under StrictMode the first effect's response is the only one.
  useEffect(() => {
    current.current = token;
    if (!token) {
      started.current = undefined;
      return;
    }
    if (started.current === token) return;
    started.current = token;
    void verify(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verify only reads refs and qc
  }, [token]);

  function retry() {
    if (!token || busy.current) return;
    setResult(null);
    void verify(token);
  }

  const view: VerifyView = !token ? "incomplete" : result?.token === token ? result.view : "verifying";
  // Focus the heading only when a verification result replaces the busy view.
  const focus = view !== "verifying" && result !== null;

  if (view === "verifying") {
    return (
      <div role="status" aria-busy="true">
        <AuthHeading
          title="Verifying your email…"
          adornment={
            <Loader2 aria-hidden className="ml-2 inline size-4 align-middle motion-safe:animate-spin" />
          }
        />
      </div>
    );
  }
  if (view === "success") {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading focusOnMount title="Your email is verified" sub="You can start listening now." />
        <StartListening />
      </div>
    );
  }
  if (view === "network") {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading
          focusOnMount
          title="We couldn't verify your email"
          sub="Check your connection and try again."
        />
        <Button size="lg" className="w-full" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }
  return view === "expired" ? (
    <Recovery focus={focus} title="This link has expired" body={EXPIRED_BODY} />
  ) : (
    <Recovery focus={focus} title="This link is incomplete" body={INCOMPLETE_BODY} />
  );
}
