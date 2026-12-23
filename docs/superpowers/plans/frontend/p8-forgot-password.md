# P8 Forgot Password Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/forgot-password` requests a reset email and always shows the same "Check your email" result, except for rate-limit and network errors.

**Architecture:** A client form (RHF + zod) calls `authClient.requestPasswordReset` and swaps to a success view. The resend cooldown reuses a generic `useCooldown(ms)` hook extracted from S3's `useResendVerification`.

**Tech Stack:** better-auth 1.7 React client, React Hook Form, zod 4, P5 parts.

**Spec:** `docs/superpowers/specs/frontend/pages/p8-forgot-password.md`

## Global Constraints

- No account enumeration. Any API response other than 429 or network shows success.
- Cooldown is **60s**. Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Enumeration:** an unknown email must render exactly the same DOM as a known one. → Task 1 test `same view for unknown email`.
2. **Double submit** sends one request. → Task 1 test.
3. **Send again during the cooldown** is ignored. → Task 1 test.
4. **The email echoed in the success text** must appear exactly as typed, including `+` and `'`. → Task 1 test `echoes email verbatim` with `o'brien+test@e2e.test`.
5. **`returnTo` carried to "Back to sign in"** and sanitised. → Task 1 test.

---

### Task 1: Forgot-password page

**Files:** Create `app/(auth)/forgot-password/page.tsx`, `features/auth/components/forgot-password-form.tsx`, `lib/use-cooldown.ts`, `features/auth/forgot-password.test.tsx`. Modify `features/auth/hooks/use-resend-verification.ts` to use `useCooldown`.

**Interfaces:**
- Produces: `useCooldown(ms: number): { cooling: boolean; start(): void }`.

- [ ] **Step 1: Write the failing tests:**
  - Validation errors.
  - `calls with redirectTo`.
  - `same view for unknown email`: the API returns 400 → the same success text as for 200.
  - `rate limited`: 429 → the alert, no success view.
  - `single submit`.
  - `send again cooldown`.
  - `echoes email verbatim`.
  - `back link keeps safe returnTo`.
  - `useCooldown` resets after `ms`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/forgot-password`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Then rerun the S3 verify-banner tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): forgot-password page`.

### Task 2: End-to-end

**Files:** Create `e2e/forgot-password.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e forgot-password`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): forgot-password e2e`.
