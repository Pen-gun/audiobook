# P7 Verify email (`/verify-email`)

**Piece id:** P7 · **Needs:** S3, P5 (`AuthHeading`) · **Route:** `app/(auth)/verify-email/page.tsx`
**Read with:**
- [S2](../shared/s2-api-auth.md): `authClient`, `adoptSession`, `useMe`
- [S3](../shared/s3-layout.md): `useResendVerification`
- API: `apps/api/src/lib/authHelper/auth.ts`. The email link is `{WEB_URL}/verify-email?token=…`, and `autoSignInAfterVerification: true`.

## Purpose and audience

This is where the link in the verification email lands. The page confirms the email with the API, signs the user in (Better Auth does this after verification), and sends them on to listen. Anyone with the link can use it, signed in or not.

## Wireframes (the `(auth)` column)

```
 Verifying your email…              (h1)  + 16px inline spinner after the text, aria-busy
```
```
 Your email is verified             (h1)
 You can start listening now.       (body, muted)
 [       Start listening       ]    primary → /
```
```
 This link has expired              (h1)
 Verification links work once and expire after a while. Send yourself a new one.
 [       Send a new link       ]    primary (signed in)   — or —   [ Sign in ] (signed out)
```

## Components and copy

| Case | h1 | Body | Action |
|---|---|---|---|
| Verifying | **Verifying your email…** | — | — |
| Success | **Your email is verified** | **You can start listening now.** | **Start listening** → `/` |
| `INVALID_TOKEN`, `TOKEN_EXPIRED` or any 4xx | **This link has expired** | **Verification links work once and expire after a while. Send yourself a new one.** | Signed in and unverified: **Send a new link** (`useResendVerification(me.email)`, then **Email sent**). Signed in and already verified: **Start listening** → `/`, with the body **Your email is already verified.** Signed out: **Sign in** → `/sign-in?returnTo=%2F` |
| No `token` param | **This link is incomplete** | **Open the link from your email again, or send yourself a new one.** | As the expired case |
| Network / 5xx | **We couldn't verify your email** | **Check your connection and try again.** | **Try again** (re-runs the verification) |

`<title>`: **Verify email · Earmark**.

**Flow:**
1. A client effect runs once per token. A `useRef` guard stops the React dev double effect from using the token twice.
2. Call `authClient.verifyEmail({ query: { token } })`.
3. Success → `adoptSession(qc)` (the link may belong to another account than the signed-in one) → success view, with focus on the h1.

## Data

| Endpoint | Use |
|---|---|
| `GET /api/auth/verify-email?token=` (via `authClient.verifyEmail`) | Verify, and set the session cookie |
| `GET /api/me` | Picks the expired-case action |
| `POST /api/auth/send-verification-email` | Resend |

## States

All are in the table above. There is no empty state.

## Done when

1. Vitest:
   - Success view after a resolved verify. `verifyEmail` is called exactly once under `StrictMode`.
   - The expired view for each of the three signed-in/out variants.
   - The missing-token view.
   - A network error → "We couldn't verify your email", and Try again calls `verifyEmail` again.
2. Playwright: `/verify-email?token=bogus` while signed out → "This link has expired" with Sign in. As `E2E_USERS.unverified` → "Send a new link" → "Email sent". (The success path is covered by Vitest. Real tokens are signed by the API and not readable in e2e.)
3. axe is clean.

## Open questions

None.
