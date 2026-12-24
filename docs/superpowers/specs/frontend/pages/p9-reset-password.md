# P9 Reset password (`/reset-password`)

**Piece id:** P9 · **Needs:** S3, P5 (auth parts) · **Route:** `app/(auth)/reset-password/page.tsx`
**Read with:**
- [S2](../shared/s2-api-auth.md): `authClient`
- [P5](p5-sign-in.md): `AuthHeading`, `FormAlert`, `PasswordInput`, `authErrorMessage`
- [P6](p6-sign-up.md): password rules (8–128)
- API: the emailed link is `{WEB_URL}/reset-password?token=…`

## Purpose and audience

This is where the reset email lands. The person sets a new password, then signs in with it. Better Auth doesn't sign them in after a reset.

## Wireframes (the `(auth)` column)

```
 Choose a new password                    (h1)
 New password
 [                            👁 ]
 At least 8 characters.
 Confirm new password
 [                            👁 ]
 [        Change password       ]          primary lg, full width
```
```
 Your password has been changed           (h1)
 Sign in with your new password.
 [            Sign in           ]          primary → /sign-in
```
```
 This reset link has expired              (h1)
 Reset links work once and expire after a while. Request a new one.
 [      Request a new link      ]          primary → /forgot-password
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **New password · Earmark** |
| New password | Label **New password**, `autoComplete="new-password"`, helper **At least 8 characters.**, errors as P6 |
| Confirm | Label **Confirm new password**. Mismatch → **The passwords don't match.** |
| Submit | **Change password** |
| Success | h1 **Your password has been changed** · **Sign in with your new password.** · **Sign in** → `/sign-in` |
| Invalid or expired token (`INVALID_TOKEN`, `TOKEN_EXPIRED`, any 400/401), a `?error=INVALID_TOKEN` param, or a missing `token` | h1 **This reset link has expired** · **Reset links work once and expire after a while. Request a new one.** · **Request a new link** → `/forgot-password` |
| 429 / network | `FormAlert` (P5's `authErrorMessage(err, "reset")`) |

**Flow:** `authClient.resetPassword({ newPassword, token })`. Success → success view, with focus on its h1. The API ends every session of the user on a reset, so success also clears the client identity with `applyIdentity(qc, null)`: the navbar shows Sign in and `/sign-in` does not bounce to `/`.

## Data

| Endpoint | Body |
|---|---|
| `POST /api/auth/reset-password` (via `authClient.resetPassword`) | `{ newPassword, token }` |

## States

| State | Behaviour |
|---|---|
| Missing or invalid token on load | The expired view is shown directly. The form is never shown. |
| Loading | Submit `loading` |
| Error | As in the table |
| Success | Success view |

## Done when

1. Vitest:
   - Mismatch error.
   - A short password error.
   - Success view.
   - API `INVALID_TOKEN` → expired view.
   - No token → expired view without rendering the form.
   - `?error=INVALID_TOKEN` → expired view.
   - One request on a double submit.
2. Playwright: `/reset-password` (no token) → "This reset link has expired". `/reset-password?token=bogus` → submit a valid password → the expired view.
3. axe is clean.

## Open questions

None.
