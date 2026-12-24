import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

// Signed-in visitors are allowed: people sometimes reset while signed in.
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  const target = Array.isArray(returnTo) ? returnTo[0] : returnTo;

  return <ForgotPasswordForm returnTo={target ?? "/"} />;
}
