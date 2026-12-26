"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { returnToSuffix, safeReturnTo } from "@/lib/return-to";
import { useResendVerification } from "../hooks/use-resend-verification";
import { AuthHeading } from "./auth-heading";

export function SignUpSuccess({
  email,
  signedIn,
  returnTo,
}: {
  email: string;
  signedIn: boolean;
  returnTo: string;
}) {
  const router = useRouter();
  const { send, state } = useResendVerification(email);

  // Not signed in: the email may already have an account (its owner was emailed). Say nothing
  // that tells the two cases apart.
  if (!signedIn) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading
          focusOnMount
          title="Check your email"
          sub={`We sent a message to ${email}. Open it to continue, then sign in.`}
        />
        <Button size="lg" className="w-full" onClick={() => router.replace(`/sign-in${returnToSuffix(returnTo)}`)}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        focusOnMount
        title="Check your email"
        sub={`We sent a link to ${email}. Open it to verify your account. You can browse while you wait.`}
      />
      <Button size="lg" className="w-full" onClick={() => router.replace(safeReturnTo(returnTo))}>
        Continue
      </Button>
      <p className="text-small text-muted-foreground">
        Didn&apos;t get it?{" "}
        <Button
          variant="link"
          className="h-auto p-0 text-small"
          onClick={send}
          loading={state === "sending"}
          disabled={state === "sent"}
        >
          {state === "sent" ? "Email sent" : "Resend email"}
        </Button>
      </p>
    </div>
  );
}
