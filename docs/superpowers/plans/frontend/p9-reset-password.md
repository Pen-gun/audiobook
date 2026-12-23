# P9 Reset Password Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/reset-password?token=` sets a new password with confirmation, and shows success or expired views.

**Architecture:** A client form (RHF + zod with a `refine` for the match) calls `authClient.resetPassword`. The view is chosen from the token's presence, the `error` param and the API result.

**Tech Stack:** better-auth 1.7 React client, React Hook Form, zod 4, P5 parts.

**Spec:** `docs/superpowers/specs/frontend/pages/p9-reset-password.md`

## Global Constraints

- Password rules **8–128**, as in P6. Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **No token:** the form must never render, so nobody types a password for nothing. → Task 1 test.
2. **Password managers** fill both fields: `autoComplete="new-password"` on both. → Task 1 test checks the attributes.
3. **Confirm mismatch only through whitespace:** passwords aren't trimmed, so `"abcdefgh "` ≠ `"abcdefgh"` is a mismatch. → Task 1 test.
4. **A reused token** (second submit after success in another tab) → expired view. → covered by the `INVALID_TOKEN` test.
5. **Double submit** sends one request. → Task 1 test.

---

### Task 1: Reset-password page

**Files:** Create `app/(auth)/reset-password/page.tsx`, `features/auth/components/reset-password-form.tsx`, `features/auth/reset-password.test.tsx`. Modify `features/auth/schemas.ts` (`resetPasswordSchema`).

**Interfaces:**
- Produces: `resetPasswordSchema = z.object({ password: <P6 password rule>, confirm: z.string() }).refine(v => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match." })`.

- [ ] **Step 1: Write the failing tests:**
  - `no token shows expired without form`: `queryByLabelText("New password")` is null.
  - `error param shows expired`.
  - `mismatch`, including the trailing-space case.
  - `short password`.
  - `autocomplete attributes`.
  - `success view`.
  - `invalid token from api`: → expired.
  - `single submit`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/reset-password`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): reset-password page`.

### Task 2: End-to-end

**Files:** Create `e2e/reset-password.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e reset-password`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): reset-password e2e`.
