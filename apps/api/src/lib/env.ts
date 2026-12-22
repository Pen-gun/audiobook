import "dotenv/config";

// Fail fast at boot instead of failing obscurely on the first request.
// Optional (not listed): S3_ENDPOINT, RESEND_API_KEY, GOOGLE_CLIENT_ID,
// GOOGLE_CLIENT_SECRET, COOKIE_DOMAIN. SUPER_ADMIN_* are read by the seed only.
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
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
}
