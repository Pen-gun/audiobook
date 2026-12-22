import "dotenv/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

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

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
  },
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
  },
});

export type Auth = typeof auth;
