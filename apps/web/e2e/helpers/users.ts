const PASSWORD = "listen-e2e-123";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set; define it in apps/api/.env (loaded by e2e/global-setup.ts)`);
  }
  return value;
}

export const E2E_USERS = {
  listener: { email: "listener@e2e.test", password: PASSWORD, name: "Ada Listener" },
  unverified: { email: "unverified@e2e.test", password: PASSWORD, name: "Una Verified" },
  moderator: { email: "moderator@e2e.test", password: PASSWORD, name: "Mo Derator" },
  banned: { email: "banned@e2e.test", password: PASSWORD, name: "Ban Ned" },
  /** Read lazily: SUPER_ADMIN_* are loaded from apps/api/.env by global-setup. */
  get admin() {
    return { email: requireEnv("SUPER_ADMIN_EMAIL"), password: requireEnv("SUPER_ADMIN_PASSWORD") };
  },
};
