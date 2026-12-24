"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { returnToSuffix } from "@/lib/return-to";
import { useCooldown } from "@/lib/use-cooldown";
import { authErrorMessage } from "../auth-error";
import { signInSchema, type SignInValues } from "../schemas";
import { AuthHeading } from "./auth-heading";
import { FormAlert } from "./form-alert";

const COOLDOWN_MS = 60_000;
const schema = signInSchema.pick({ email: true });
type Values = Pick<SignInValues, "email">;

/**
 * Requests the reset email. Returns an alert message only for a rate limit or a network failure;
 * every other outcome (including API errors) is reported as sent so the page never reveals
 * whether an account exists.
 */
async function requestReset(email: string): Promise<string | null> {
  try {
    // Better Auth returns HTTP errors as `{ error }` but throws a TypeError on a network failure.
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error?.status === 429 || error?.status === 0) return authErrorMessage(error, "reset");
  } catch (err) {
    return authErrorMessage(err, "reset");
  }
  return null;
}

export function ForgotPasswordForm({ returnTo }: { returnTo: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const busy = useRef(false);
  const { cooling, start } = useCooldown(COOLDOWN_MS);

  // No defaultValues: a "" default would overwrite a value the browser autofilled before hydration.
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const back = `/sign-in${returnToSuffix(returnTo)}`;

  // Shared by the first send and "Send again": a guarded request, the alert, and the cooldown on success.
  async function send(email: string): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setMessage(null); // so a repeated identical failure is a change and refocuses the alert
    const failure = await requestReset(email);
    busy.current = false;
    setPending(false);
    if (failure) {
      setMessage(failure);
      return false;
    }
    start();
    return true;
  }

  async function onValid({ email }: Values) {
    if (await send(email)) setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading
          focusOnMount
          title="Check your email"
          sub={`If an account exists for ${sentTo}, we've sent a link to reset your password. It may take a minute to arrive.`}
        />
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href={back}>Back to sign in</Link>
        </Button>
        <FormAlert message={message} />
        <p className="text-small text-muted-foreground">
          Didn&apos;t get it?{" "}
          <Button
            variant="link"
            className="h-auto p-0 text-small aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:no-underline"
            onClick={() => {
              if (!cooling) void send(sentTo);
            }}
            loading={pending}
            aria-disabled={cooling || undefined}
          >
            {cooling ? "Sent" : "Send again"}
          </Button>
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title="Reset your password" sub="Enter the email you signed up with and we'll send you a link." />
      <form method="post" noValidate onSubmit={(e) => void handleSubmit(onValid, () => setMessage(null))(e)} className="flex flex-col gap-4">
        <FormField id="email" label="Email" error={errors.email?.message}>
          {(control) => (
            <Input type="email" autoComplete="email" required readOnly={pending} {...control} {...register("email")} />
          )}
        </FormField>
        <FormAlert message={message} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Send reset link
        </Button>
      </form>
      <Link href={back} className="text-center text-small text-primary underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
