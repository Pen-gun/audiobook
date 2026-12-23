# P7 Verify Email Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/verify-email?token=` verifies the email once, then shows success, expired (with the right action), incomplete or network-error views.

**Architecture:** A client component with a pure view-state reducer. It runs `authClient.verifyEmail` once per token (ref-guarded) and refreshes auth state on success.

**Tech Stack:** better-auth 1.7 React client, TanStack Query (for `useMe`), P5's `AuthHeading`.

**Spec:** `docs/superpowers/specs/frontend/pages/p7-verify-email.md`

## Global Constraints

- Copy is exactly as in the spec table.
- Never call `verifyEmail` twice for the same token automatically. Only the user's **Try again** re-runs it.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **StrictMode double effect** consuming the token twice and showing "expired" after a real success. → Task 1 test `verifies once under StrictMode`.
2. **A token with URL-encoded characters** passes through decoded exactly once. → Task 1 test `passes token unchanged`.
3. **A signed-in, already-verified user clicking an old link** must see "already verified", not a scary error. → Task 1 test.
4. **Slow network:** the verifying view must not flash success before the request resolves. → covered by `success view after resolve`.
5. **Resend with no session** must not be offered. → Task 1 test `signed out sees Sign in`.

---

### Task 1: Verify view

**Files:** Create `app/(auth)/verify-email/page.tsx`, `features/auth/components/verify-email-view.tsx`, `features/auth/verify-state.ts`, `features/auth/verify-email.test.tsx`.

**Interfaces:**
- Consumes: `authClient`, `refreshAuthState`, `useMe` (S2). `useResendVerification` (S3). `AuthHeading` (P5).
- Produces: `type VerifyView = "verifying" | "success" | "expired" | "incomplete" | "network"`. `verifyViewFor(result: { error?: { status?: number } } | "missing" | "throw"): VerifyView`.

- [ ] **Step 1: Write the failing tests:**
  - `verifyViewFor`: missing → incomplete. Status 400/401/403/404/410 → expired. Status 0, 500 or a throw → network. No error → success.
  - `verifies once under StrictMode`: render inside `<StrictMode>` → `verifyEmail` is called once.
  - `passes token unchanged`: `?token=a%2Bb` → called with `{ query: { token: "a+b" } }`.
  - `success view after resolve`: "Your email is verified", with the link "Start listening" → `/`, and `invalidateQueries` called.
  - `expired variants`: signed in and unverified → "Send a new link". Signed in and verified → "Your email is already verified." plus "Start listening". `signed out sees Sign in`.
  - `network retry`: the first call rejects → "We couldn't verify your email". "Try again" → a second call.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/verify-email`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): verify-email page`.

### Task 2: End-to-end

**Files:** Create `e2e/verify-email.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e verify-email`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): verify-email e2e`.
