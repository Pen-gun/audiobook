# P5 Sign In Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/sign-in` with email + password, optional Google, `returnTo`, ban detection and every error state.

**Architecture:** The server `page.tsx` redirects signed-in users. The client `SignInForm` uses React Hook Form + zod, calls `authClient.signIn.email`, then checks `/api/me` for a ban before redirecting. Shared auth-form parts (`AuthHeading`, `FormAlert`, `PasswordInput`, `GoogleButton`, `OrDivider`) are created here and reused by P6–P9.

**Tech Stack:** better-auth 1.7 React client, React Hook Form, zod 4, shadcn Form, Input and Button.

**Spec:** `docs/superpowers/specs/frontend/pages/p5-sign-in.md`

## Global Constraints

- Every copy string comes from the spec table.
- Redirects always go through `safeReturnTo`.
- The Google button shows only when `GOOGLE_AUTH_ENABLED`.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Open redirect through `returnTo`** after sign-in. → Task 2 test `unsafe returnTo goes home`.
2. **Email with surrounding spaces or upper case** (`"  Ada@E2E.test "`): trim before sending (Better Auth lower-cases on its side). → Task 2 test `trims email`.
3. **Pressing Enter twice** sends one sign-in request. → Task 2 test `single submit`.
4. **Banned account:** the session must not remain after the 403. → Task 2 test `banned signs out`.
5. **Autofill:** fields filled by the browser before hydration must still submit. RHF reads the DOM values, so use `register` (uncontrolled), not controlled state. → Task 3 manual check in Chrome with saved credentials.

---

### Task 1: Shared auth form parts

**Files:** Create `features/auth/components/{auth-heading,form-alert,password-input,google-button,or-divider}.tsx`, `features/auth/auth-parts.test.tsx`.

**Interfaces:**
- Produces:
  - `<AuthHeading title sub? />` renders the h1 and sub.
  - `<FormAlert message: string | null />` uses `role="alert"`, gets `tabIndex={-1}`, and is focused when the message changes.
  - `<PasswordInput {...registerProps} autoComplete />` with a show/hide toggle.
  - `<GoogleButton returnTo: string />` renders nothing when the flag is off.
  - `<OrDivider />`.
  - `authErrorMessage(err: { status?: number; code?: string } | null, context: "sign-in" | "sign-up" | "reset"): string`. It maps the codes to the spec copy. Unknown → **Something went wrong. Try again.**

- [ ] **Step 1: Write the failing tests:**
  - `authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" }, "sign-in")` → the mismatch copy. `({ status: 429 })` → "Too many attempts. Wait a minute and try again.".
  - `password toggle`: clicking "Show password" sets `type="text"` and `aria-pressed="true"`.
  - `form alert focuses on message`.
  - `google hidden when flag off`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/auth/auth-parts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): shared auth form parts`.

### Task 2: Sign-in page and form

**Files:** Create `app/(auth)/sign-in/page.tsx`, `features/auth/components/sign-in-form.tsx`, `features/auth/schemas.ts` (zod `signInSchema`), `features/auth/sign-in.test.tsx`.

**Interfaces:**
- Consumes: `authClient`, `refreshAuthState`, `safeReturnTo`, `qk.me`, `getServerMe` (S2).
- Produces: `signInSchema = z.object({ email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email address."), password: z.string().min(1, "Enter your password.") })`.

- [ ] **Step 1: Write the failing tests** (mock `authClient`):
  - `empty submit shows field errors and focuses email`.
  - `trims email`: `signIn.email` is called with `{ email: "Ada@E2E.test", password }`.
  - `single submit`: two Enter presses → one call.
  - `wrong credentials alert`: the mock returns `{ error: { status: 401, code: "INVALID_EMAIL_OR_PASSWORD" } }` → the alert text and focus.
  - `banned signs out`: sign-in ok, `/me` → 403 `BANNED` → `signOut` called and "This account has been suspended.".
  - `success redirects to returnTo`: `?returnTo=%2Fbooks%2Fx` → `replace("/books/x")`.
  - `unsafe returnTo goes home`: `?returnTo=https%3A%2F%2Fevil.com` → `replace("/")`.
  - `google error param`: `?error=google` → "Google sign-in didn't work. Try again or use your email.".
  - `signed in visitor redirected` (server): `getServerMe` → user → `redirect("/")`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): sign-in page`.

### Task 3: End-to-end

**Files:** Create `e2e/sign-in.spec.ts`. Update `e2e/helpers/auth.ts`: `signInAs` now drives the real form.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e sign-in`. Expected: PASS. Then rerun the whole e2e suite, since `signInAs` changed. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): sign-in e2e`.
