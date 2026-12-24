"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { refreshAuthState } from "@/features/access-control/api/refresh-auth-state";
import { meQueryFn } from "@/features/access-control/api/use-me";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { returnToSuffix, safeReturnTo } from "@/lib/return-to";
import { authErrorMessage } from "../auth-error";
import { signUpSchema, type SignUpValues } from "../schemas";
import { AuthField } from "./auth-field";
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
  const [sentTo, setSentTo] = useState<string | null>(null);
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
    if (code === "PASSWORD_TOO_SHORT") {
      return setError("password", { message: "Use at least 8 characters." }, { shouldFocus: true });
    }
    if (code === "PASSWORD_TOO_LONG") {
      return setError("password", { message: "Use 128 characters or fewer." }, { shouldFocus: true });
    }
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

    // The account exists and is signed in, so the panel shows even if refreshing the session state fails.
    // No router.refresh(): the server page redirects signed-in visitors and would skip the panel.
    try {
      await refreshAuthState(qc);
      qc.setQueryData(qk.me, await meQueryFn());
    } catch {
      // The navbar refetches me on its own.
    }
    setSentTo(values.email);
  }

  if (sentTo) return <SignUpSuccess email={sentTo} returnTo={returnTo} />;

  const emailError = errors.email ? (
    <>
      {errors.email.message}
      {errors.email.type === "taken" ? (
        <>
          {" "}
          <Link href={`/sign-in${carry}`} className="text-primary underline-offset-4 hover:underline">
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
        <AuthField id="name" label="Name" error={errors.name?.message}>
          {(control) => <Input autoComplete="name" required readOnly={pending} {...control} {...register("name")} />}
        </AuthField>

        <AuthField id="email" label="Email" error={emailError}>
          {(control) => (
            <Input type="email" autoComplete="email" required readOnly={pending} {...control} {...register("email")} />
          )}
        </AuthField>

        <AuthField id="password" label="Password" helper="At least 8 characters." error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              autoComplete="new-password"
              required
              readOnly={pending}
              {...control}
              {...register("password")}
            />
          )}
        </AuthField>

        <FormAlert message={message} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Create account
        </Button>
      </form>

      <OrDivider />
      <GoogleButton returnTo={target} />

      <p className="text-small text-muted-foreground">
        Already have an account?{" "}
        <Link href={`/sign-in${carry}`} className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
