import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/features/auth/components/auth-heading";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { safeReturnTo } from "@/lib/return-to";
import { getServerMe } from "@/lib/server/session";

export const metadata: Metadata = { title: "Sign in" };

type Param = string | string[] | undefined;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: Param; error?: Param }>;
}) {
  const { returnTo, error } = await searchParams;
  const target = Array.isArray(returnTo) ? returnTo[0] : returnTo;
  if (await getServerMe()) redirect(safeReturnTo(target));

  // Better Auth may append its own `error` parameter, so it can repeat.
  const googleError = [error ?? []].flat().includes("google");

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title="Welcome back" sub="Sign in to keep listening." />
      <SignInForm returnTo={target ?? "/"} googleError={googleError} />
    </div>
  );
}
