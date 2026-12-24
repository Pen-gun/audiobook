# S3 Layouts, error pages, sign-up gate, verify banner

**Piece id:** S3 · **Needs:** S2 · **Used by:** every page
**Read with:** [Design system](../2026-12-24-design-system.md) §4 (fixed chrome), §9 (states), §11 (accessibility) · [S2](s2-api-auth.md) (`useMe`, `safeReturnTo`, `authClient`)

## Purpose and audience

S3 sets the page frames, so that every page is just content:

- **`(main)`**: everything listeners and visitors see. It has the navbar, the content, the footer, and the player bar when something is loaded.
- **`(auth)`**: sign-in and related pages. A quiet centred column with no navbar, footer or player.
- **`(admin)`**: owned by S7. S3 only reserves the route group.

S3 also owns two shared behaviours:

- **Sign-up gate.** Signed-out visitors who press Play, Add to library, Add bookmark or Rate get a dialog asking them to sign up, and they return to the same page afterwards (research P1, P2).
- **Verify-email prompt.** Signed-in users with an unverified email see a slim banner, and get a dialog if they try to play. The API refuses streaming with `EMAIL_NOT_VERIFIED`, so the UI explains this before they hit it.

Audience: everyone.

## Routes and files

| File | Role |
|---|---|
| `app/(main)/layout.tsx` | `<Navbar/>`, `<VerifyEmailBanner/>`, `<main id="main" tabIndex={-1}>{children}</main>`, `<Footer/>`, `<PlayerHost/>`, `<SignUpGate/>`. Main gets `pb-[var(--player-h,0px)]`. |
| `app/(auth)/layout.tsx` | Centred column (max width 400px, 16px side gutters). The "Earmark" wordmark (links to `/`) sits 48px above the content. No navbar or footer. |
| `app/not-found.tsx` | Page-level error pattern: serif h1 **Page not found**, line **The page you're looking for doesn't exist or has moved.**, link **Go to home**. |
| `app/(main)/error.tsx` | Client error boundary. h1 **Something went wrong**, line **Try again, or come back in a minute.**, buttons **Try again** (`retry()`; Next 16.5 passes `retry`, which re-fetches and re-renders, where `reset` only clears state) and **Go to home** (link). |
| `app/global-error.tsx` | The same copy with its own `<html>`/`<body>` and no fonts (rare). |
| `components/navbar/navbar.tsx` | **Stub**: `<header>` with the wordmark. S4 replaces it. |
| `components/footer/footer.tsx` | **Stub**: empty `<footer>`. S5 replaces it. |
| `features/player/components/player-host.tsx` | **Stub**: renders `null`. S6 replaces it. |
| `features/auth/components/sign-up-gate.tsx` | The gate dialog. |
| `features/auth/hooks/use-gate.ts` | `useGate()`: a small Zustand store plus helpers (below). |
| `features/auth/components/verify-email-banner.tsx` | The banner. |

## Wireframes

**`(main)` frame, desktop and phone**

```
┌──────────────────────────── navbar (64px, S4) ───────────────────────────┐
├─ verify banner (only when signed in + unverified, 40px) ─────────────────┤
│  ⚠ Verify your email to start listening.  Resend email           [×]     │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│                      <main id="main"> page content                       │
│                                                                          │
├──────────────────────────── footer (S5) ─────────────────────────────────┤
└──────────── player bar (fixed, 80px desktop / 64px phone, S6) ───────────┘
```

**`(auth)` frame (the same layout at every width; the column caps at 400px)**

```
                 Earmark                         ← wordmark, links to /
          ┌──────────────────────────┐
          │  page content (P5–P9)    │           max-w 400px, no card box
          └──────────────────────────┘
```

**Sign-up gate dialog** (Dialog on desktop, bottom Sheet below `md`)

```
┌────────────────────────────────────────────┐
│ Sign up to start listening             [×] │  ← h3, title depends on reason
│                                            │
│ Earmark is free. Create an account to      │
│ play books, pick up where you left off     │
│ and keep a library.                        │
│                                            │
│ [        Sign up free        ]  (primary)  │  full width
│ [          Sign in           ] (secondary) │
└────────────────────────────────────────────┘
```

## Components and copy

**`useGate()`** (Zustand store, client):
- `state: { open: false } | { open: true; kind: "signup"; reason: GateReason; returnTo: string } | { open: true; kind: "verify"; email: string }`
- `type GateReason = "play" | "save" | "bookmark" | "review"`
- `close()`

Feature code never touches the store directly. It calls the hook `useRequireListener()`, which returns `requireListener(reason, opts?): Promise<boolean>`:
- It first waits for `me` (`queryClient.fetchQuery(qk.me)`).
- It returns `true` when `me` is non-null and, for `reason === "play"`, `me.user.emailVerified` is also true.
- Otherwise it opens the matching dialog and returns `false`.
- `returnTo` is `window.location.pathname + window.location.search` at the moment of the call, not when `me` arrives.
- `opts.isCancelled` is for an action that can be dropped while it waits: once it returns `true`, nothing opens, no error shows and the result is `false`.

Every listener-only action calls it first, for example `if (!(await requireListener("play"))) return;`.

**Sign-up gate copy**

| Reason | Title | Body (the same for all) |
|---|---|---|
| `play` | **Sign up to start listening** | **Earmark is free. Create an account to play books, pick up where you left off and keep a library.** |
| `save` | **Sign up to keep a library** | same |
| `bookmark` | **Sign up to save bookmarks** | same |
| `review` | **Sign up to rate this book** | same |

Buttons:
- **Sign up free** → `/sign-up?returnTo={encoded returnTo}`
- **Sign in** → `/sign-in?returnTo={encoded}`

**Verify dialog**
- Title: **Verify your email to listen**
- Body: **We sent a link to {email}. Open it, then come back and press play.**
- Buttons:
  - **Resend email** (primary) calls `authClient.sendVerificationEmail({ email })`. Success → the button changes to **Email sent** (disabled) for 60s. Failure → toast with the error message.
  - **Close** (ghost).

**VerifyEmailBanner**
- Shown when `useMe().data?.user.emailVerified === false`.
- `--muted` background, `--warning` icon (`MailWarning`), `small` text **Verify your email to start listening.**
- Link-button **Resend email**, with the same behaviour as the dialog.
- Close `×` (`aria-label="Dismiss"`) hides the banner for the session (`sessionStorage` key `earmark.verifyBanner.dismissed.{userId}`, so the next account in the tab still sees its own).
- Not shown on `(auth)` pages.

## Data

| Endpoint | Used for |
|---|---|
| `GET /api/me` (via `useMe`) | Signed-in state, `emailVerified`, email shown in the verify dialog |
| `POST /api/auth/send-verification-email` (via `authClient.sendVerificationEmail`) | Resend email |

## States

| State | Behaviour |
|---|---|
| Loading | While `useMe` is loading, `requireListener` treats the user as signed out only after the query resolves. Gated buttons stay enabled, and the click waits on `me` with `queryClient.fetchQuery(qk.me)` before deciding. |
| Error | `error.tsx` and `not-found.tsx` as above. Resend failure → toast. |
| Empty | Not applicable. |
| Success | Resend → **Email sent** state on the button. |

## Behaviour notes

- Focus: when the dialog opens, focus moves to its title. When it closes, focus goes back to the button that opened it (Radix default). `Esc` closes it.
- On every client navigation within `(main)`, the route-change handler in `layout` moves focus to `#main`. Use `usePathname` in a small client component `FocusMainOnRouteChange`. Skip it on first load.
- `--player-h` is a CSS variable on `<body>`, set by S6 (`0px` when the player is hidden). S3 only reads it.

## Done when

1. Vitest:
   - `requireListener("play", null)` opens the signup gate with `reason "play"` and the current path as `returnTo`.
   - With an unverified `me`, it opens the verify dialog.
   - With a verified `me`, it returns `true` and opens nothing.
   - The `"save"` reason with an unverified `me` returns `true`. Only play needs verification.
2. Playwright:
   - Visiting `/nope` shows **Page not found** with status 404.
   - Throwing in a test-only route shows **Something went wrong** and **Try again** recovers.
   - The banner appears for an unverified seeded user and stays hidden after dismiss and reload in the same tab.
3. axe is clean on `not-found` and with the gate dialog open.
4. At 390px the gate is a bottom sheet. Tab cycles inside it and `Esc` closes it.

## Open questions

None.
