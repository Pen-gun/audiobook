import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "New password" };

// Signed-in visitors are allowed: the emailed link works in any session.
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const { token, error } = await searchParams;
  const value = Array.isArray(token) ? token[0] : token;
  // Any `error` entry means the link failed upstream, whatever its value.
  return <ResetPasswordForm token={error === undefined ? value || undefined : undefined} />;
}
