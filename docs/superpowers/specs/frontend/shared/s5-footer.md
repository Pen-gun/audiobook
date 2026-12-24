# S5 Footer

**Piece id:** S5 · **Needs:** S3 · **Used by:** every `(main)` page
**Read with:** [Design system](../2026-12-24-design-system.md) §3, §4 · [S3](s3-layout.md) (stub to replace: `components/footer/footer.tsx`, export `Footer`, no props) · [S2](s2-api-auth.md) (`useMe`)

## Purpose and audience

The footer is a calm close to each page: it repeats the main links, says where the free recordings come from, and gives the copyright line. It is not a sitemap. Everyone sees it, signed in or not, with only the account links changing.

## Wireframes

**Desktop (≥ md)**
```
──────────────────────────────────────────────────────────────────────── 1px --border
                                                                          96px top padding (64 on phone)
Earmark                         Listen            Account
Audiobooks, free to stream.     Home              Sign in        ← signed out
                                Browse            Sign up
                                Library*          — or —
                                                  Your library   ← signed in
                                                  Sign out

Many recordings are public-domain readings from LibriVox volunteers.     ← caption, muted
© 2026 Earmark                                                           ← caption, muted
                                                                          48px bottom padding
```
`*` Library is shown only when signed in.

**Phone (< md):** a single column in the order wordmark and tagline → Listen → Account → credit → copyright, with 32px between groups.

## Components and copy

| Element | Detail |
|---|---|
| Wordmark | **Earmark**, Newsreader 500, 22px, links to `/`. |
| Tagline | **Audiobooks, free to stream.** `small`, `--muted-foreground`. |
| Column headings | **Listen**, **Account**. `label` style, `--subtle-foreground`, as `<h2>` elements with the `label` visual style (one `h1` per page stays on the page). |
| Listen links | **Home** `/` · **Browse** `/browse` · **Library** `/library` (signed in). `small`, `--foreground`, underline on hover. 8px apart. |
| Account (signed out) | **Sign in** `/sign-in?returnTo={current}` · **Sign up** `/sign-up?returnTo={current}` (`useReturnTo` from S2, as in the navbar) |
| Account (signed in) | **Your library** `/library` · **Sign out** (a button styled as a link, same behaviour as the navbar's) |
| Credit | **Many recordings are public-domain readings from LibriVox volunteers.** The word **LibriVox** links to `https://librivox.org` (`rel="noopener"`, opens in the same tab). This is a factual credit: LibriVox imports link to LibriVox audio (platform spec §9). |
| Copyright | **© {current year} Earmark**. The year comes from `new Date().getFullYear()` at render. |

Landmark: `<footer>` with `<nav aria-label="Footer">` around the two link columns.

## Data

| Endpoint | Use |
|---|---|
| `GET /api/me` via `useMe` | Picks which account links to show |
| `POST /api/auth/sign-out` | Sign out (reuse the navbar's `useSignOut` hook from S4 if it was extracted; otherwise extract it now to `features/auth/hooks/use-sign-out.ts`) |

## States

| State | Behaviour |
|---|---|
| Loading | Account column shows the signed-out links until `me` resolves. No skeleton; the footer is far from the fold. |
| Error / empty | Not applicable. Errors count as signed out. |
| Success | Sign out → `/`. |

## Done when

1. Vitest: signed out shows Sign in and Sign up with no Library. Signed in shows Your library, Sign out and Library. The copyright contains the current year. The LibriVox link has `href="https://librivox.org"`.
2. Visual check at 1440 and 390 against the wireframes. The footer is fully visible above the player bar, because `<main>` padding comes from S3.
3. axe is clean, and the footer `nav` has an accessible name.

## Open questions

1. **Terms and privacy pages.** Neither the spec nor the API mention them, so the footer has no legal links. Add them when those pages exist.
