# P6 Sign Up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/sign-up` with name, email, password and optional Google, followed by a "Check your email" panel with Continue and Resend.

**Architecture:** The server `page.tsx` redirects signed-in users. The client `SignUpForm` (RHF + zod) calls `authClient.signUp.email`, refreshes auth state, and swaps to `SignUpSuccess` in place.

**Tech Stack:** better-auth 1.7 React client, React Hook Form, zod 4, P5's shared parts, S3's `useResendVerification`.

**Spec:** `docs/superpowers/specs/frontend/pages/p6-sign-up.md`

## Global Constraints

- Password limits **8–128**, name max **100**, all trimmed except the password.
- Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Name made only of spaces** → "Enter your name.". → Task 1 test.
2. **Email-taken error with a `returnTo`:** the "Sign in instead" link keeps it. → Task 1 test.
3. **Double submit** creates one account request. → Task 1 test.
4. **A password of 8 spaces** is valid by length, but the password is not trimmed and Better Auth accepts it. This is documented and tested, so the behaviour doesn't change by accident. → Task 1 test `password not trimmed`.
5. **Navigating away from the success panel and back:** the form shows again, signed in, so the server redirects. Acceptable. → Task 2 e2e checks that `/sign-up` redirects once signed in.

---

### Task 1: Form and success panel

**Files:** Create `app/(auth)/sign-up/page.tsx`, `features/auth/components/{sign-up-form,sign-up-success}.tsx`, `features/auth/sign-up.test.tsx`. Modify `features/auth/schemas.ts` (add `signUpSchema`).

**Interfaces:**
- Consumes: P5 parts, `authErrorMessage`, `useResendVerification` (S3), `refreshAuthState`, `safeReturnTo` (S2).
- Produces: `signUpSchema = z.object({ name: z.string().trim().min(1, "Enter your name.").max(100), email: (as sign-in), password: z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer.") })`.

- [ ] **Step 1: Write the failing tests:**
  - `empty submit shows three errors`.
  - `short password`.
  - `blank name`: "   " → "Enter your name.".
  - `password not trimmed`: `" pass word "` → `signUp.email` receives `password: " pass word "`.
  - `email taken`: mock `{ error: { code: "USER_ALREADY_EXISTS" } }` → "An account with this email already exists." plus a link `/sign-in?returnTo=%2Fbooks%2Fx`.
  - `single submit`.
  - `success panel`: shows "We sent a link to ada@example.com.", focuses the h1, and Continue → `replace("/books/x")`.
  - `resend cooldown`: as in S3.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/sign-up`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): sign-up page`.

### Task 2: End-to-end

**Files:** Create `e2e/sign-up.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus `signed in visitor redirected from sign-up`, plus axe on the form and the panel. Generate the email with `e2e+${Date.now()}@e2e.test`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e sign-up`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): sign-up e2e`.
