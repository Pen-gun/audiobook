import "dotenv/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";

import { buildIpAddressOptions } from "#src/lib/authHelper/ip-address";
import { assertValidProfile } from "#src/lib/authHelper/profile";
import { sendEmail } from "#src/lib/email";
import { prisma } from "#src/lib/prisma-helper";

const isProd = process.env.NODE_ENV === "production";

/**
 * Origins allowed to send credentialed (cookie) requests to the auth handler
 * and CORS. Comma-separated in TRUSTED_ORIGINS; defaults to the local web dev
 * server. React Native has no fixed origin; it talks to the API directly (no
 * CORS), so it does not need to be listed here.
 */
export const trustedOrigins = (
  process.env.TRUSTED_ORIGINS ?? "http://localhost:3001"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const webUrl = (process.env.WEB_URL ?? "http://localhost:3001").replace(/\/+$/, "");
const googleId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const cookieDomain = process.env.COOKIE_DOMAIN?.trim() || undefined;
// Client IP resolution for Better Auth's rate limiter (TRUSTED_PROXY_HEADERS / TRUSTED_PROXIES).
const ipAddress = buildIpAddressOptions(process.env);

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const linkEmail = (heading: string, link: string, cta: string) =>
  `<p>${escapeHtml(heading)}</p><p><a href="${link}">${escapeHtml(cta)}</a></p><p>If the button does not work, copy this link: ${link}</p>`;

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    // Unverified users may sign in and browse; streaming checks emailVerified.
    requireEmailVerification: false,
    // A reset usually follows a lost or leaked password: any session already holding it must end.
    revokeSessionsOnPasswordReset: true,
    // Sign-up answers the same for new and existing emails (no account enumeration); the
    // web app signs in right after. The real owner of an existing email is told by email.
    autoSignIn: false,
    onExistingUserSignUp: async ({ user }) => {
      void sendEmail({
        to: user.email,
        subject: "Someone tried to sign up with your email",
        html: linkEmail(
          "Someone tried to create an Eartone account with this email, which already has one. If it was you, sign in or reset your password.",
          `${webUrl}/sign-in`,
          "Sign in",
        ),
      });
    },
    sendResetPassword: async ({ user, token }) => {
      const link = `${webUrl}/reset-password?token=${encodeURIComponent(token)}`;
      void sendEmail({
        to: user.email,
        subject: "Reset your password",
        html: linkEmail("Reset your Eartone password.", link, "Reset password"),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    // Off: a verify link is a bearer token, so auto sign-in would let anyone who sends their own
    // link switch the victim's browser into the sender's account (login CSRF).
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ user, token }) => {
      const link = `${webUrl}/verify-email?token=${encodeURIComponent(token)}`;
      void sendEmail({
        to: user.email,
        subject: "Verify your email address",
        html: linkEmail("Confirm your email to finish setting up Eartone.", link, "Verify email"),
      });
    },
  },
  ...(googleId && googleSecret
    ? { socialProviders: { google: { clientId: googleId, clientSecret: googleSecret } } }
    : {}),
  databaseHooks: {
    account: {
      create: {
        // A password may have been set by someone who never controlled the inbox (sign-up with
        // another person's email). Once Google proves who owns the email and links to the user,
        // drop that password and end every session it opened; the owner can set a new one by reset.
        after: async (account) => {
          if (account.providerId === "credential") return;
          const { count } = await prisma.account.deleteMany({
            where: { userId: account.userId, providerId: "credential" },
          });
          if (count > 0) await prisma.session.deleteMany({ where: { userId: account.userId } });
        },
      },
    },
    session: {
      create: {
        // A ban must also stop new sign-ins (email, Google, verify-email auto sign-in),
        // not only the sessions that existed when the ban was set.
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { bannedAt: true },
          });
          if (user?.bannedAt) {
            throw new APIError("FORBIDDEN", { message: "This account is banned", code: "BANNED" });
          }
        },
      },
    },
    user: {
      update: {
        before: async (data) => {
          assertValidProfile(data);
        },
      },
      create: {
        before: async (user) => {
          assertValidProfile(user);
        },
        after: async (user) => {
          try {
            const role = await prisma.role.findUnique({ where: { key: "listener" } });
            if (!role) {
              console.error("[auth] listener role missing; new user has no role", user.id);
              return;
            }
            await prisma.userRole.createMany({
              data: [{ userId: user.id, roleId: role.id }],
              skipDuplicates: true,
            });
          } catch (err) {
            console.error("[auth] failed to attach listener role", err);
          }
        },
      },
    },
  },
  rateLimit: { enabled: process.env.NODE_ENV !== "test", window: 60, max: 20 },
  user: {
    additionalFields: {
      isSuperAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
      bannedAt: { type: "date", required: false, input: false },
    },
  },
  trustedOrigins,
  advanced: {
    // Disable the CSRF / Origin check ONLY outside production so the API can be
    // exercised with curl / Postman locally (no Origin header) without hitting
    // MISSING_OR_NULL_ORIGIN. This MUST stay enabled in production.
    disableCSRFCheck: !isProd,
    crossSubDomainCookies: { enabled: !!cookieDomain, domain: cookieDomain },
    defaultCookieAttributes: { sameSite: "lax", secure: isProd },
    ...(ipAddress ? { ipAddress } : {}),
  },
});

export type Auth = typeof auth;
