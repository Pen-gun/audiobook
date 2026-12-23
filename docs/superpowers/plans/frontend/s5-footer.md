# S5 Footer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace S3's footer stub with the real footer: wordmark and tagline, Listen and Account link columns, LibriVox credit, copyright.

**Architecture:** A client component (it needs `useMe`). Sign-out logic is shared with the navbar through `features/auth/hooks/use-sign-out.ts`.

**Tech Stack:** Next.js 16, Vitest.

**Spec:** `docs/superpowers/specs/frontend/shared/s5-footer.md`

## Global Constraints

- Keep the export `Footer` with no props, in `components/footer/footer.tsx`.
- Copy is exactly as in the spec. Spacing: 96px top padding (64 on phone), 48px bottom padding, 32px between groups on phone.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Year boundary:** render the year at request time, not build time (no static constant). → Task 1 test `uses current year` with a mocked system time of 2027-01-01.
2. **Duplicate h1:** the column headings must be `h2`, never `h1`. → Task 1 test `no h1 in footer`.
3. **Sign-out double click** sends one request. → Task 1 test `sign out once`.
4. **Narrow screens:** the 320px layout must not overflow (long tagline). → Task 1 manual check.
5. **External link safety:** the LibriVox link has `rel="noopener"`. → Task 1 test.

---

### Task 1: Footer

**Files:** Create or modify `components/footer/footer.tsx`, `components/footer/footer.test.tsx`. Create `features/auth/hooks/use-sign-out.ts` if S4 didn't extract it, and refactor `components/navbar/account-menu.tsx` to use it.

**Interfaces:**
- Consumes: `useMe`, `authClient`, `refreshAuthState` (S2).
- Produces: `useSignOut(): { signOut(): Promise<void>; pending: boolean }`. It signs out, refreshes auth state, pushes `/`, and ignores calls while `pending`.

- [ ] **Step 1: Write the failing tests:**
  - `signed out links`: links with names "Sign in" (`/sign-in`) and "Sign up" (`/sign-up`). No link named "Library".
  - `signed in links`: "Your library", the button "Sign out", and the link "Library".
  - `uses current year`: `vi.setSystemTime(new Date("2027-01-01"))` → the text "© 2027 Earmark".
  - `no h1 in footer`: `queryByRole("heading", { level: 1 })` is null. The headings "Listen" and "Account" are level 2.
  - `librivox link`: `href="https://librivox.org"` and `rel` contains `noopener`.
  - `sign out once`: two quick clicks → `authClient.signOut` called once.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test components/footer`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Manual check at 1440, 768, 390 and 320: matches the wireframe, with no overflow.
- [ ] **Step 5:** Commit `feat(web): footer`.
