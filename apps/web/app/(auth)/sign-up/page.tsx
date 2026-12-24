import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { safeReturnTo } from "@/lib/return-to";
import { getServerMe } from "@/lib/server/session";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  const target = Array.isArray(returnTo) ? returnTo[0] : returnTo;
  if (await getServerMe()) redirect(safeReturnTo(target));

  return <SignUpForm returnTo={target ?? "/"} />;
}
