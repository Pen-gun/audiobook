# P5 Sign in (`/sign-in`)

**Piece id:** P5 · **Needs:** S3 · **Route:** `app/(auth)/sign-in/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.1, §8.2 (inputs: label above, errors under the field), §11.8
- [S2](../shared/s2-api-auth.md): `authClient`, `adoptSession`, `safeReturnTo`, `GOOGLE_AUTH_ENABLED`, `ApiError`
- [S3](../shared/s3-layout.md): `(auth)` layout
- [Research](../2026-12-24-competitor-research.md): P2, P13

## Purpose and audience

Signed-out visitors sign in with email + password, or Google when enabled, and return to where they were (`returnTo`). A signed-in user who opens this page is redirected to `returnTo` straight away.

## Wireframe (the same at every width; the column is max 400px, from S3)

```
                 Earmark
 Welcome back                              (h1 serif, h2 size on phone)
 Sign in to keep listening.                (body, muted)
 24px
 Email
 [                                ]
 Password                    Forgot password?   ← link, small, right-aligned on the label row
 [                            👁 ]               ← show/hide toggle
 [           Sign in            ]           primary lg, full width
 ───────────────  or  ───────────────       (only if Google enabled)
 [  G  Continue with Google     ]           secondary lg, full width
 24px
 New to Earmark? Create an account          (small; link)
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **Sign in · Earmark** |
| h1 / sub | **Welcome back** / **Sign in to keep listening.** |
| Email | Label **Email**, `type="email"`, `autoComplete="email"`, required. Empty → **Enter your email.** Invalid → **Enter a valid email address.** |
| Password | Label **Password**, `type="password"`, `autoComplete="current-password"`, required → **Enter your password.** The toggle is an icon button **Show password** / **Hide password** (`aria-pressed`). |
| Forgot link | **Forgot password?** → `/forgot-password` (carries `returnTo`) |
| Submit | **Sign in**, `loading` while pending |
| Wrong credentials (`INVALID_EMAIL_OR_PASSWORD` or 401) | Form-level alert above the button (`role="alert"`, `--destructive`): **That email and password don't match. Try again or reset your password.** Focus moves to the alert. |
| Banned (after sign-in, `GET /api/me` → 403 `BANNED`) | Sign out immediately. Alert: **This account has been suspended.** |
| Rate limited (429) | Alert: **Too many attempts. Wait a minute and try again.** |
| Network | Alert: the S2 offline message. |
| Google | **Continue with Google** (shown when `GOOGLE_AUTH_ENABLED`) → `authClient.signIn.social({ provider: "google", callbackURL: origin + returnTo, errorCallbackURL: origin + "/sign-in?error=google" + (returnTo !== "/" ? "&returnTo=" + encodeURIComponent(returnTo) : "") })` |
| `?error=google` | Alert: **Google sign-in didn't work. Try again or use your email.** |
| Switch link | **New to Earmark?** + link **Create an account** → `/sign-up?returnTo=…` |

**Flow:**
1. Validate with zod (`email`, `password` non-empty).
2. `authClient.signIn.email({ email, password })`.
3. `adoptSession(qc)`: drops the previous user's data, fetches `GET /api/me` and seeds it. A `BANNED` error here is the ban case.
4. `router.replace(safeReturnTo(returnTo))`.

## Data

| Endpoint | Body / fields |
|---|---|
| `POST /api/auth/sign-in/email` (via `authClient.signIn.email`) | `{ email, password }` → session cookie. Errors carry `code`. |
| `GET /api/auth/sign-in/social` (via `authClient.signIn.social`) | provider `google` |
| `GET /api/me` | ban check |

## States

| State | Behaviour |
|---|---|
| Already signed in | The server `page.tsx` calls `getServerMe()`. If non-null → `redirect(safeReturnTo(returnTo))`. |
| Loading | Submit `loading`, inputs `readOnly` |
| Error | As in the table |
| Success | Redirect. No toast. |

## Done when

1. Vitest:
   - Empty submit shows both field errors and focuses Email.
   - A bad email format shows its error.
   - A 401 shows the mismatch alert and focuses it.
   - `/me` 403 BANNED → `signOut` called and the suspended alert.
   - Success → `replace("/books/x")` for `?returnTo=%2Fbooks%2Fx`, and `replace("/")` for `?returnTo=https://evil.com`.
   - The Google button is hidden when the flag is off.
   - `?error=google` shows its alert.
   - The show/hide toggle switches the input type.
2. Playwright:
   - `E2E_USERS.listener` signs in from `/sign-in?returnTo=%2Flibrary` and lands on `/library`.
   - A wrong password shows the alert.
   - `E2E_USERS.banned` sees "This account has been suspended." and stays signed out.
   - Visiting `/sign-in` while signed in redirects to `/`.
3. axe is clean. Errors are announced, and every input has a visible label.

## Open questions

Google button visibility depends on index question 4 (env flag).
