import { auth } from "#src/lib/authHelper/auth";
import type { PrismaClient } from "#generated/prisma/client";

/**
 * Creates (or promotes) the super admin. An existing non-super-admin account
 * with this email is promoted only if `password` matches its credentials, so
 * someone who pre-registered the email cannot be handed super admin.
 */
export async function ensureSuperAdmin(prisma: PrismaClient, email: string, password: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.isSuperAdmin) return existing;

  if (!existing) {
    await auth.api.signUpEmail({ body: { email, password, name: "Super Admin" } });
  } else {
    try {
      await auth.api.signInEmail({ body: { email, password } });
    } catch {
      throw new Error(
        "SUPER_ADMIN_EMAIL belongs to an existing account whose password does not match SUPER_ADMIN_PASSWORD; refusing to promote",
      );
    }
  }
  return prisma.user.update({
    where: { email },
    data: { isSuperAdmin: true, emailVerified: true },
  });
}
