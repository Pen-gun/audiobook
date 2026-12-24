# P6 Sign up (`/sign-up`)

**Piece id:** P6 · **Needs:** S3, P5 (shared auth parts) · **Route:** `app/(auth)/sign-up/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.2, §11.8
- [S2](../shared/s2-api-auth.md): `authClient`, `adoptSession`, `safeReturnTo`
- [S3](../shared/s3-layout.md): `useResendVerification`
- [P5](p5-sign-in.md): `AuthHeading`, `FormAlert`, `PasswordInput`, `GoogleButton`, `OrDivider`, `authErrorMessage`
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §9 Auth

## Purpose and audience

Signed-out visitors create a free account with name, email and password, or Google. The API sends a verification email on sign-up and signs the user in straight away (`requireEmailVerification: false`), so they can browse right away. Listening needs a verified email, so after sign-up the page says to check their inbox, then lets them continue to where they were.

## Wireframes

**Form**
```
                 Earmark
 Create your account                       (h1)
 Free to stream. No card needed.           (body, muted)
 Name
 [                                ]
 Email
 [                                ]
 Password
 [                            👁 ]
 At least 8 characters.                    (helper, caption)
 [        Create account        ]          primary lg, full width
 ───────────────  or  ───────────────
 [  G  Continue with Google     ]
 Already have an account? Sign in
```

**After success (it replaces the form in place; the URL is unchanged)**
```
 Check your email                          (h1)
 We sent a link to ada@example.com. Open it to verify your account.
 You can browse while you wait.
 [          Continue            ]          primary → returnTo
 Didn't get it? Resend email               (link-button, 60s cooldown → "Email sent")
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **Sign up · Earmark** |
| h1 / sub | **Create your account** / **Free to stream. No card needed.** |
| Name | Label **Name**, `autoComplete="name"`, required, trimmed, max 100 → **Enter your name.** |
| Email | As P5 (`autoComplete="email"`). |
| Password | Label **Password**, `autoComplete="new-password"`, helper **At least 8 characters.**, min 8 → **Use at least 8 characters.**, max 128 → **Use 128 characters or fewer.** (Better Auth's default limits) |
| Submit | **Create account** |
| Email taken (`USER_ALREADY_EXISTS`, or `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) | Error under Email: **An account with this email already exists.** plus the link **Sign in instead** → `/sign-in?returnTo=…` |
| Password too short or long from the server | The matching field error above |
| Rate limit / network / other | `FormAlert` with `authErrorMessage(err, "sign-up")` |
| Google | As P5 (`GoogleButton`). Google accounts are verified, so the success panel is skipped; Better Auth redirects to `callbackURL`. |
| Switch link | **Already have an account?** + **Sign in** |
| Success panel | h1 **Check your email** · body **We sent a link to {email}. Open it to verify your account. You can browse while you wait.** · **Continue** → `router.replace(safeReturnTo(returnTo))` · **Didn't get it?** + **Resend email** (`useResendVerification(email)`) |

**Flow:**
1. `authClient.signUp.email({ name, email, password })`.
2. Then `adoptSession(qc)`. If it fails the panel still shows: the account exists.
3. Show the success panel and move focus to its h1.

## Data

| Endpoint | Body |
|---|---|
| `POST /api/auth/sign-up/email` (via `authClient.signUp.email`) | `{ name, email, password }`. The API hook gives the user the Listener role and sends the verification email. |
| `POST /api/auth/send-verification-email` | Resend |

## States

| State | Behaviour |
|---|---|
| Already signed in | Server redirect to `safeReturnTo(returnTo)`. |
| Loading | Submit `loading`, inputs read-only |
| Error | As in the table |
| Success | Success panel |

## Done when

1. Vitest:
   - Empty submit → three field errors.
   - A 7-character password → "Use at least 8 characters.".
   - `USER_ALREADY_EXISTS` → the email error with the "Sign in instead" link carrying `returnTo`.
   - Success → the panel with the email, and focus on "Check your email".
   - Continue → `replace(returnTo)`.
   - Resend has a 60s cooldown.
   - One request on a double submit.
2. Playwright: sign up a unique `e2e+{timestamp}@e2e.test` → the success panel. Continue → `/`. The navbar shows the account menu and the verify banner. Signing up again with the same email → the "already exists" error.
3. axe is clean on both the form and the success panel.

## Open questions

None.
