import "dotenv/config";

// Fail fast at boot instead of failing obscurely on the first request.
// Optional (not listed): S3_ENDPOINT, S3_PRESIGN_ENDPOINT, GOOGLE_CLIENT_ID,
// GOOGLE_CLIENT_SECRET, COOKIE_DOMAIN, TRUSTED_PROXY_HEADERS, TRUSTED_PROXIES.
// SUPER_ADMIN_* are read by the seed only.
const required = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "WEB_URL",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_FORCE_PATH_STYLE",
  "S3_PUBLIC_BASE_URL",
];

// In production, emails must really be sent: without Resend, reset and verify
// links (tokens included) would only exist in the logs.
const requiredInProduction = ["RESEND_API_KEY"];

export function validateEnv(env: Record<string, string | undefined>): void {
  const keys = env.NODE_ENV === "production" ? [...required, ...requiredInProduction] : required;
  const missing = keys.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}

validateEnv(process.env);
