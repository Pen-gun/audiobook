# P8 Forgot password (`/forgot-password`)

**Piece id:** P8 · **Needs:** S3, P5 (auth parts) · **Route:** `app/(auth)/forgot-password/page.tsx`
**Read with:**
- [S2](../shared/s2-api-auth.md): `authClient`, `safeReturnTo`
- [P5](p5-sign-in.md): `AuthHeading`, `FormAlert`, `authErrorMessage`, `signInSchema.email`
- API: `sendResetPassword` emails `{WEB_URL}/reset-password?token=…`

## Purpose and audience

A signed-out visitor who forgot their password enters their email and gets a reset link. The page never says whether an account exists for that email (no account enumeration).

## Wireframes (the `(auth)` column)

```
 Reset your password                      (h1)
 Enter the email you signed up with and we'll send you a link.   (body, muted)
 Email
 [                                ]
 [        Send reset link       ]          primary lg, full width
 Back to sign in                           (link, small, centred)
```
```
 Check your email                          (h1, replaces the form)
 If an account exists for ada@example.com, we've sent a link to reset your
 password. It may take a minute to arrive.
 [        Back to sign in       ]          secondary → /sign-in?returnTo=…
 Didn't get it? Send again                 (link-button, 60s cooldown → "Sent")
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **Reset password · Earmark** |
| h1 / sub | **Reset your password** / **Enter the email you signed up with and we'll send you a link.** |
| Email | As P5, same validation messages |
| Submit | **Send reset link** |
| Success | h1 **Check your email** · body **If an account exists for {email}, we've sent a link to reset your password. It may take a minute to arrive.** · **Back to sign in** · **Didn't get it?** + **Send again** (60s cooldown, label **Sent** while cooling) |
| Rate limited (429) | `FormAlert` **Too many attempts. Wait a minute and try again.** |
| Network | `FormAlert` with the S2 offline message |
| Any other API error | Treated as success (no enumeration), so the success view shows |
| Back link | **Back to sign in** → `/sign-in` (carries `returnTo` if present) |

**Flow:** `authClient.requestPasswordReset({ email, redirectTo: window.location.origin + "/reset-password" })`. The API's own hook builds the emailed link. `redirectTo` is passed for Better Auth's validation.

## Data

| Endpoint | Body |
|---|---|
| `POST /api/auth/request-password-reset` (via `authClient.requestPasswordReset`) | `{ email, redirectTo }` |

## States

| State | Behaviour |
|---|---|
| Loading | Submit `loading` |
| Success | Success view, with focus on the h1 |
| Error | Only 429 and network show alerts. Everything else shows success. |
| Signed in | Allowed. People sometimes reset while signed in. No redirect. |

## Done when

1. Vitest:
   - Empty and invalid email errors.
   - Success view text with the email.
   - A 404 or 400 from the API still shows success.
   - 429 → the alert.
   - Send again has a 60s cooldown.
   - `requestPasswordReset` is called with `redirectTo` ending `/reset-password`.
2. Playwright: submit `E2E_USERS.listener.email` → "Check your email". Submit `nobody@e2e.test` → the same view.
3. axe is clean.

## Open questions

None.
