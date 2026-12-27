"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckDraw } from "@/components/check-draw";
import { Button } from "@/components/ui/button";
import { useMe } from "@/features/access-control/api/use-me";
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

/** Success: signed-in visitors go listen, signed-out ones (verifying signs nobody in) sign in. */
function Verified() {
  const { data: me, isPending } = useMe();
  return (
    <div className="flex flex-col gap-6">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <CheckDraw className="size-6" />
      </span>
      <AuthHeading
        focusOnMount
        title="Your email is verified"
        sub={me || isPending ? "You can start listening now." : "Sign in to start listening."}
      />
      {isPending ? null : me ? (
        <StartListening />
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
  // Every settled result, by token: returning to an earlier token shows its result, not a new request.
  const [results, setResults] = useState<Record<string, VerifyView>>({});
  // Tokens already sent (only the user's Try again may send one twice) and those awaiting a response.
  const started = useRef(new Set<string>());
  const inflight = useRef(new Set<string>());

  const verify = useCallback(
    async (forToken: string) => {
      inflight.current.add(forToken);
      try {
        let view: VerifyView;
        try {
          view = verifyViewFor(await authClient.verifyEmail({ query: { token: forToken } }));
        } catch {
          view = verifyViewFor("throw");
        }
        if (view === "success") {
          // Verifying signs nobody in, so whoever is signed in stays; refetch me in case it was
          // their own address that just became verified.
          await qc.invalidateQueries({ queryKey: qk.me }).catch(() => undefined);
        }
        setResults((r) => ({ ...r, [forToken]: view }));
      } finally {
        inflight.current.delete(forToken);
      }
    },
    [qc],
  );

  // Once per token, even under StrictMode's double effect and when navigating back to an earlier token.
  useEffect(() => {
    if (!token || started.current.has(token)) return;
    started.current.add(token);
    void verify(token);
  }, [token, verify]);

  function retry() {
    if (!token || inflight.current.has(token)) return;
    setResults((r) => Object.fromEntries(Object.entries(r).filter(([t]) => t !== token)));
    void verify(token);
  }

  const settled = token ? results[token] : undefined;
  const view: VerifyView = !token ? "incomplete" : (settled ?? "verifying");
  // Focus the heading only when a verification result replaces the busy view.
  const focus = settled !== undefined;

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
  if (view === "success") return <Verified />;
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
