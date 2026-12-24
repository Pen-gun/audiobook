"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { refreshAuthState } from "@/features/access-control/api/refresh-auth-state";
import { meQueryFn } from "@/features/access-control/api/use-me";
import { authClient } from "@/lib/auth-client";
import { qk } from "@/lib/query-keys";
import { returnToSuffix, safeReturnTo } from "@/lib/return-to";
import { authErrorMessage, GOOGLE_FAILED } from "../auth-error";
import { signInSchema, type SignInValues } from "../schemas";
import { AuthField } from "./auth-field";
import { FormAlert } from "./form-alert";
import { GoogleButton } from "./google-button";
import { OrDivider } from "./or-divider";
import { PasswordInput } from "./password-input";

export function SignInForm({ returnTo, googleError }: { returnTo: string; googleError: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [message, setMessage] = useState<string | null>(googleError ? GOOGLE_FAILED : null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  // No defaultValues: a "" default would overwrite a value the browser autofilled before hydration.
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });

  const target = safeReturnTo(returnTo);
  const carry = returnToSuffix(returnTo);

  function fail(err: unknown) {
    setMessage(authErrorMessage(err, "sign-in"));
    busy.current = false;
    setPending(false);
  }

  async function onValid(values: SignInValues) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(null); // so a repeated identical failure is a change and refocuses the alert
    try {
      // Better Auth returns HTTP errors as `{ error }` but throws a TypeError on a network failure.
      const res = await authClient.signIn.email(values);
      if (res.error) return fail(res.error);

      // Call the query function directly: going through the query cache would run the global onBanned handler.
      let me;
      try {
        me = await meQueryFn();
      } catch (err) {
        if ((err as { code?: string }).code === "BANNED") {
          await authClient.signOut().catch(() => undefined);
        }
        return fail(err);
      }
      if (!me) return fail(null); // the session cookie was not accepted

      await refreshAuthState(qc);
      qc.setQueryData(qk.me, me);
      router.replace(target); // stay loading until the navigation lands
    } catch (err) {
      fail(err);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form method="post" noValidate onSubmit={(e) => void handleSubmit(onValid, () => setMessage(null))(e)} className="flex flex-col gap-4">
        <AuthField id="email" label="Email" error={errors.email?.message}>
          {(control) => (
            <Input type="email" autoComplete="email" required readOnly={pending} {...control} {...register("email")} />
          )}
        </AuthField>

        <AuthField
          id="password"
          label="Password"
          error={errors.password?.message}
          aside={
            <Link
              href={`/forgot-password${carry}`}
              className="text-small text-primary underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          }
        >
          {(control) => (
            <PasswordInput
              autoComplete="current-password"
              required
              readOnly={pending}
              {...control}
              {...register("password")}
            />
          )}
        </AuthField>

        <FormAlert message={message} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Sign in
        </Button>
      </form>

      <OrDivider />
      <GoogleButton returnTo={target} />

      <p className="text-small text-muted-foreground">
        New to Earmark?{" "}
        <Link href={`/sign-up${carry}`} className="text-primary underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
