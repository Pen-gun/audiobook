"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { adoptSession } from "@/features/access-control/api/apply-identity";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "../auth-error";
import { passwordLengthError, resetPasswordSchema, type ResetPasswordValues } from "../schemas";
import { AuthHeading } from "./auth-heading";
import { FormAlert } from "./form-alert";
import { PasswordInput } from "./password-input";

type View = "form" | "expired" | "done";

/** `token` is undefined when the link had none (or carried an `error` param): the expired view shows at once. */
export function ResetPasswordForm({ token }: { token: string | undefined }) {
  const [view, setView] = useState<View>(token ? "form" : "expired");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const qc = useQueryClient();

  // No defaultValues: a "" default would overwrite a value the browser autofilled before hydration.
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordValues>({ resolver: zodResolver(resetPasswordSchema) });

  function fail(err: unknown) {
    const { code, status } = (err ?? {}) as { code?: string; status?: number };
    busy.current = false;
    setPending(false);
    // Length codes are 400s too, so they come before "any other 400/401 means the link is dead".
    const lengthError = passwordLengthError(code);
    if (lengthError) return setError("password", { message: lengthError }, { shouldFocus: true });
    if (status === 400 || status === 401) return setView("expired");
    setMessage(authErrorMessage(err, "reset"));
  }

  async function onValid({ password }: ResetPasswordValues) {
    if (busy.current || !token) return;
    busy.current = true;
    setPending(true);
    setMessage(null); // so a repeated identical failure is a change and refocuses the alert
    try {
      // Better Auth returns HTTP errors as `{ error }` but throws a TypeError on a network failure.
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (error) return fail(error);
    } catch (err) {
      return fail(err);
    }
    // The API ended every session of the account that was reset, which may or may not be this browser's: read
    // who is signed in now instead of assuming nobody is. The previous identity is purged either way.
    await adoptSession(qc).catch(() => null);
    busy.current = false;
    setPending(false);
    setView("done");
  }

  // The expired view only takes focus when it replaces the form, not when it is the first render.
  if (view === "expired") {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading
          focusOnMount={!!token}
          title="This reset link has expired"
          sub="Reset links work once and expire after a while. Request a new one."
        />
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  if (view === "done") {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading focusOnMount title="Your password has been changed" sub="Sign in with your new password." />
        <Button asChild size="lg" className="w-full">
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title="Choose a new password" />
      <form
        method="post"
        noValidate
        onSubmit={(e) => void handleSubmit(onValid, () => setMessage(null))(e)}
        className="flex flex-col gap-4"
      >
        <FormField id="password" label="New password" helper="At least 8 characters." error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              autoComplete="new-password"
              noun="new password"
              required
              readOnly={pending}
              {...control}
              {...register("password")}
            />
          )}
        </FormField>
        <FormField id="confirm" label="Confirm new password" error={errors.confirm?.message}>
          {(control) => (
            <PasswordInput
              autoComplete="new-password"
              noun="password confirmation"
              required
              readOnly={pending}
              {...control}
              {...register("confirm")}
            />
          )}
        </FormField>
        <FormAlert message={message} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Change password
        </Button>
      </form>
    </div>
  );
}
