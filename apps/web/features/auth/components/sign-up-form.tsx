"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adoptSession } from "@/features/access-control/api/apply-identity";
import { authClient } from "@/lib/auth-client";
import { returnToSuffix, safeReturnTo } from "@/lib/return-to";
import { authErrorMessage } from "../auth-error";
import { passwordLengthError, signUpSchema, type SignUpValues } from "../schemas";
import { AuthHeading } from "./auth-heading";
import { FormAlert } from "./form-alert";
import { GoogleButton } from "./google-button";
import { OrDivider } from "./or-divider";
import { PasswordInput } from "./password-input";
import { SignUpSuccess } from "./sign-up-success";

const EMAIL_TAKEN = "An account with this email already exists.";

export function SignUpForm({ returnTo }: { returnTo: string }) {
  const qc = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<{ email: string; signedIn: boolean } | null>(null);
  const busy = useRef(false);

  // No defaultValues: a "" default would overwrite a value the browser autofilled before hydration.
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema) });

  const target = safeReturnTo(returnTo);
  const carry = returnToSuffix(returnTo);

  function fail(err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    busy.current = false;
    setPending(false);
    if (code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return setError("email", { type: "taken", message: EMAIL_TAKEN }, { shouldFocus: true });
    }
    const lengthError = passwordLengthError(code);
    if (lengthError) return setError("password", { message: lengthError }, { shouldFocus: true });
    setMessage(authErrorMessage(err, "sign-up"));
  }

  async function onValid(values: SignUpValues) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(null); // so a repeated identical failure is a change and refocuses the alert
    try {
      // Better Auth returns HTTP errors as `{ error }` but throws a TypeError on a network failure.
      const res = await authClient.signUp.email(values);
      if (res.error) return fail(res.error);
    } catch (err) {
      return fail(err);
    }

    // Sign-up answers the same whether or not the email was free, and starts no session. Sign in
    // with the same password: it works for a new account (or the owner's own), and fails without
    // telling an existing account apart from anything else.
    let signedIn = false;
    try {
      const res = await authClient.signIn.email({ email: values.email, password: values.password });
      signedIn = !res.error;
    } catch {
      // Offline between the two calls: the panel asks them to sign in.
    }

    // The panel shows even if loading the new user fails.
    // No router.refresh(): the server page redirects signed-in visitors and would skip the panel.
    if (signedIn) {
      try {
        await adoptSession(qc);
      } catch {
        // The navbar refetches me on its own.
      }
    }
    setSent({ email: values.email, signedIn });
  }

  if (sent) return <SignUpSuccess email={sent.email} signedIn={sent.signedIn} returnTo={returnTo} />;

  const emailError = errors.email ? (
    <>
      {errors.email.message}
      {errors.email.type === "taken" ? (
        <>
          {" "}
          <Link href={`/sign-in${carry}`} className="text-primary underline underline-offset-4">
            Sign in instead
          </Link>
        </>
      ) : null}
    </>
  ) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title="Create your account" sub="Free to stream. No card needed." />
      <form method="post" noValidate onSubmit={(e) => void handleSubmit(onValid, () => setMessage(null))(e)} className="flex flex-col gap-4">
        <FormField id="name" label="Name" error={errors.name?.message}>
          {(control) => <Input autoComplete="name" required readOnly={pending} {...control} {...register("name")} />}
        </FormField>

        <FormField id="email" label="Email" error={emailError}>
          {(control) => (
            <Input type="email" autoComplete="email" required readOnly={pending} {...control} {...register("email")} />
          )}
        </FormField>

        <FormField id="password" label="Password" helper="At least 8 characters." error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              autoComplete="new-password"
              required
              readOnly={pending}
              {...control}
              {...register("password")}
            />
          )}
        </FormField>

        <FormAlert message={message} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Create account
        </Button>
      </form>

      <OrDivider />
      <GoogleButton returnTo={target} />

      <p className="text-small text-muted-foreground">
        Already have an account?{" "}
        <Link href={`/sign-in${carry}`} className="text-primary underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
