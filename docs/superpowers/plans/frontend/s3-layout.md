# S3 Layouts, Error Pages, Sign-up Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `(main)` and `(auth)` route-group layouts, the error pages, the sign-up/verify gate and the verify-email banner, with stubs for the navbar, footer and player that S4–S6 replace.

**Architecture:** Route groups give each audience its own frame. A tiny Zustand store (`useGate`) drives one dialog mounted in `(main)/layout.tsx`. Every listener-only action calls `requireListener(reason, me)` before acting.

**Tech Stack:** Next.js 16 App Router, Zustand 5, shadcn Dialog and Sheet, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/frontend/shared/s3-layout.md`

## Global Constraints

- Copy is exactly as in the spec tables, sentence case, with no exclamation marks.
- The dialog is a `Dialog` at `md` and up, and a bottom `Sheet` below `md` (use `useMediaQuery("(min-width: 768px)")` from `lib/use-media-query.ts`, created here).
- `returnTo` is always built from `pathname + search` and passed through `encodeURIComponent`. Readers use `safeReturnTo` (S2).
- The session key for banner dismissal is `earmark.verifyBanner.dismissed`.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Gate pressed before `me` has loaded** (fast click on first paint): it must wait for `me` and must not wrongly show the sign-up dialog to a signed-in user. → Task 2 test `waits for me before deciding`.
2. **`returnTo` with a query string** (`/browse?genre=poetry&sort=newest`) must survive the round trip encoded. → Task 2 test `returnTo keeps search`.
3. **`sessionStorage` unavailable** (Safari private mode throws): the banner must still render and its dismiss must not crash. → Task 3 test `banner survives storage errors`.
4. **Resend spam:** a double click on **Resend email** sends one request, and the button stays disabled for 60 s. → Task 3 test `resend disables for 60s`.
5. **Focus after client navigation** must land on `#main` and not stay on the clicked link. → Task 1 e2e `focus moves to main on navigation`.

---

### Task 1: Route-group layouts, stubs, error pages

**Files:** Create `app/(main)/layout.tsx`, move `app/page.tsx` → `app/(main)/page.tsx`, create `app/(auth)/layout.tsx`, `app/not-found.tsx`, `app/(main)/error.tsx`, `app/global-error.tsx`, `components/navbar/navbar.tsx` (stub), `components/footer/footer.tsx` (stub), `features/player/components/player-host.tsx` (stub returning `null`), `components/focus-main-on-route-change.tsx`, `lib/use-media-query.ts`, `e2e/layout.spec.ts`, and the test-only route `app/(main)/__test/throw/page.tsx` (throws when `process.env.NEXT_PUBLIC_E2E === "1"`, otherwise `notFound()`).

**Interfaces:**
- Produces: `Navbar`, `Footer` and `PlayerHost` default-less named exports with **no props**. S4, S5 and S6 must keep these names and signatures. Also `useMediaQuery(query: string): boolean` (false on the server).

- [ ] **Step 1: Write the failing e2e tests** (`e2e/layout.spec.ts`):
  - `404 page`: `page.goto("/nope")` response status is 404, and the heading is "Page not found".
  - `error boundary recovers`: with `NEXT_PUBLIC_E2E=1`, `/__test/throw` shows "Something went wrong".
  - `focus moves to main on navigation`: from `/`, click a link to `/dev/design`, then `expect(page.locator("#main")).toBeFocused()`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e layout`. Expected: FAIL.
- [ ] **Step 3:** Implement the layouts and pages. Set Playwright's `webServer.env` to `{ NEXT_PUBLIC_E2E: "1" }`.
- [ ] **Step 4:** Run the e2e tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): route-group layouts and error pages`.

### Task 2: Gate store and dialog

**Files:** Create `features/auth/hooks/use-gate.ts`, `features/auth/components/sign-up-gate.tsx`, `features/auth/gate.test.tsx`. Modify `app/(main)/layout.tsx` (mount `<SignUpGate/>`).

**Interfaces:**
- Consumes: `Me`, `useMe`, `qk`, `authClient`, `safeReturnTo` (S2).
- Produces: `type GateReason = "play" | "save" | "bookmark" | "review"`. `useGate` (Zustand) with `state`, `close()`. `useRequireListener(): (reason: GateReason) => Promise<boolean>`, a hook that reads `me` with `queryClient.fetchQuery({ queryKey: qk.me, queryFn })` and then applies the spec rules. **Feature pieces call this hook, not the raw store.**

- [ ] **Step 1: Write the failing tests:**
  - `opens signup for signed-out play`: MSW `/me` 401. `await requireListener("play")` → `false`. The dialog heading is "Sign up to start listening". The **Sign up free** link `href` is `/sign-up?returnTo=%2Fbooks%2Fx` (with the location mocked to `/books/x`).
  - `returnTo keeps search`: location `/browse?genre=poetry&sort=newest` → the href contains `returnTo=%2Fbrowse%3Fgenre%3Dpoetry%26sort%3Dnewest`.
  - `opens verify for unverified play`: `/me` → `emailVerified: false`. The heading is "Verify your email to listen" and the body contains the email.
  - `allows unverified save`: `requireListener("save")` → `true`, no dialog.
  - `waits for me before deciding`: `/me` responds after 200 ms with a verified user. The promise resolves `true` and the dialog never renders.
  - Title per reason: `save` → "Sign up to keep a library", `bookmark` → "Sign up to save bookmarks", `review` → "Sign up to rate this book".
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/gate`. Expected: FAIL.
- [ ] **Step 3:** Implement, with a Dialog or Sheet chosen by `useMediaQuery`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): sign-up and verify gate`.

### Task 3: Verify-email banner and resend

**Files:** Create `features/auth/components/verify-email-banner.tsx`, `features/auth/hooks/use-resend-verification.ts`, `features/auth/verify-banner.test.tsx`. Modify `app/(main)/layout.tsx` and `sign-up-gate.tsx` (the verify dialog uses the same hook).

**Interfaces:**
- Produces: `useResendVerification(email: string): { send(): void; state: "idle" | "sending" | "sent" }`. `"sent"` lasts 60 s and then returns to `"idle"`. `send()` is ignored unless the state is `"idle"`.

- [ ] **Step 1: Write the failing tests:**
  - `banner shows for unverified`: the text "Verify your email to start listening." is visible.
  - `banner hidden for verified and signed out`.
  - `dismiss hides for session`: click **Dismiss** → hidden, and `sessionStorage.getItem("earmark.verifyBanner.dismissed") === "1"`.
  - `banner survives storage errors`: make `sessionStorage.getItem` throw → the banner still renders, and dismiss hides it in memory.
  - `resend disables for 60s`: with fake timers, a double click calls `authClient.sendVerificationEmail` once. The button reads "Email sent" and is disabled. After `vi.advanceTimersByTime(60_000)` it reads "Resend email".
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Then run axe in `e2e/layout.spec.ts` with the gate open (trigger it from a test-only button on `/__test/gate`, which is gated by `NEXT_PUBLIC_E2E`). Expected: no violations.
- [ ] **Step 5:** Commit `feat(web): verify-email banner and resend`.
