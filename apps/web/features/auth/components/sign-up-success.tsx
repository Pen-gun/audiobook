"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { safeReturnTo } from "@/lib/return-to";
import { useResendVerification } from "../hooks/use-resend-verification";
import { AuthHeading } from "./auth-heading";

export function SignUpSuccess({ email, returnTo }: { email: string; returnTo: string }) {
  const router = useRouter();
  const { send, state } = useResendVerification(email);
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
