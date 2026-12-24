const PASSWORD = "listen-e2e-123";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set; define it in apps/api/.env (loaded by e2e/global-setup.ts)`);
  }
  return value;
}

// Who writes listening progress (PUT /api/progress), so a spec that asserts on saved progress picks a user and book
// nobody else touches:
//   listener   the-silent-signal  player.spec.ts (resets it, then asserts it grows)
//   moderator  the-silent-signal  player-engine.spec.ts, player-layout.spec.ts, sign-out.spec.ts (fresh session)
//   moderator  harbor-lights      home.spec.ts "continue listening" only
//   listener   roots-and-circuits  book.spec.ts (progress, plus its library item, review and bookmarks; all cleaned up)
//   listener   harbor-lights       library.spec.ts (progress, plus its library item; saved items are removed afterwards)
//   moderator  roots-and-circuits  book.spec.ts removes the listener's review (writes no progress)
//   admin      nothing: SUPER_ADMIN_* can be a developer's own account, so no spec may change its listening history.
// The admin specs make their own records (names starting "e2e ", see helpers/admin.ts) and change roles and bans
// only on their throwaway accounts (e2e+throwaway-<spec>@e2e.test), never on the fixtures below.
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
