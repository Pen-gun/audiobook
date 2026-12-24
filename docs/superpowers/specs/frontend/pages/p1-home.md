# P1 Home and landing (`/`)

**Piece id:** P1 · **Needs:** S4, S5, S6 · **Route:** `app/(main)/page.tsx`
**Read with:**
- [S2](../shared/s2-api-auth.md): `getServerMe`, `qk.home`, `HomeData`
- [S3](../shared/s3-layout.md): gate
- [S6](../shared/s6-player.md): `usePlayBook`
- [Research](../2026-12-24-competitor-research.md): P1, P3, P12, P14

## Purpose and audience

`/` serves two audiences on one URL:

- **Signed out → landing.** A short hero says what Earmark is. Then real book rows to browse straight away, with no sign-up wall. Sign-up is asked for only when the visitor presses Play on a tile (S3 gate, reason `play`). This is the user's brief, and it matches research P1.
- **Signed in → home.** No hero. "Continue listening" first, then the same catalogue rows.

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** signed-in listeners have a hero too. It shows the greeting and their most recent unfinished book with **Resume**, or up to 5 new releases when there is none.

The server decides which one to render (`getServerMe()`), so the wrong variant never flashes.

## Wireframes

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** this applies to both landing wireframes. The hero shows up to 5 new releases, one at a time, with dots, on the colour of the current cover. It replaces the 2×2 covers and the phone's cover strip, and the proof line is gone. Phones show the headline, cover, title and author, **Listen** and dots. The catalogue sits on a rounded sheet over the hero.

**Landing, desktop (≥ lg)**
```
┌ navbar ───────────────────────────────────────────────────────────────────┐
│                                                     96px                  │
│  Great books,                              ┌──────┐ ┌──────┐               │
│  read aloud.                 (display)      │cover │ │cover │   2×2 covers  │
│                                            │ 220  │ │ 220  │   from        │
│  Stream classic and new audiobooks for     └──────┘ └──────┘   newReleases │
│  free. Pick up where you left off on any   ┌──────┐ ┌──────┐   (with cover)│
│  device.                   (body-lg, muted)│cover │ │cover │   16px gap    │
│                                            └──────┘ └──────┘               │
│  [Browse books]   Create free account                                     │
│   primary lg       link                                                   │
│  Free to stream · No ads · Picks up where you left off   (caption, muted) │
│                                                     96px                  │
│  New releases                                              Show all →     │
│  [tile][tile][tile][tile][tile][tile][tile] →                             │
│                                                     64px                  │
│  Top rated                                                 Show all →     │
│  …                                                                        │
│  Fiction / History / … (one row per genre with ≥ 1 book)                   │
│                                                     96px                  │
├────────────── full-width band, --muted background, 64px padding ──────────┤
│  Ready when you are.                         (h2 serif)                   │
│  Create a free account to start listening and keep your place in every   │
│  book.                                       (body, muted)                │
│  [Create free account]                       (primary)                    │
└───────────────────────────────────────────────────────────────────────────┘
  hero: text in 6 columns, covers in 5 columns (offset 1); covers 4px radius + book shadow, no tilt
```

**Landing, phone (< md)**
```
 64px
 Great books,
 read aloud.                    (display phone size 36px)
 Stream classic and new audiobooks …
 [      Browse books       ]    (full width)
 Create free account            (link, centred)
 Free to stream · No ads · Picks up where you left off
 [c][c][c][c] →                 4 covers, 96px, sideways scroll, below the text
 48px
 New releases          Show all
 [t][t][t]→
 …
 band: Ready when you are. / … / [Create free account] full width
```

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** this applies to both signed-in wireframes. The greeting is part of the hero, next to the unfinished book or the new releases (on phones, above them). The rows follow on the rounded sheet.

**Home (signed in), desktop**
```
  48px
  Welcome back, Paras                           (h1 serif)
  48px
  Continue listening                                         Show all →
  [tile][tile][tile][tile] →        tiles' hover play = Resume
  64px
  New releases …   Top rated …   genre rows …
```

**Home, phone:** the same order, 16px gutters, 48px between rows.

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | Landing: **Earmark · Audiobooks, free to stream.** Home: **Home · Earmark** |
| Hero h1 | **Great books, read aloud.** (display, serif). The line break after the comma is `<br>` at ≥ md only. |
| Hero body | **Stream classic and new audiobooks for free. Pick up where you left off on any device.** |
| Primary CTA | **Browse books**. Scrolls smoothly to `#catalogue` (the first row) and moves focus to its heading. Instant under reduced motion. |
| Secondary | **Create free account** (link) → `/sign-up?returnTo=%2F` |
| Proof line | **Free to stream · No ads · Picks up where you left off** |
| Cover cluster | The first 4 books in `newReleases` with a non-null `coverUrl`, each a link to its book page (`aria-label="{title} by {authorName}"`). Fewer than 4 → the cluster is hidden and the hero text spans 8 columns. |
| Rows | `BookRow` + `BookTile` (S1). |
| Closing band | h2 **Ready when you are.** · body **Create a free account to start listening and keep your place in every book.** · button **Create free account** → `/sign-up?returnTo=%2F` |
| Home h1 | **Welcome back, {first word of user.name}**. Empty name → **Welcome back** |

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** the proof line and the cover cluster are removed. The hero body, **Browse books** and the hero's **Create free account** are hidden on phones. The hero's own button is **Listen** or **Resume**, and **Pause** while its book plays.

**Rows, in order**

| Row title | Data | Show all → | Shown when |
|---|---|---|---|
| **Continue listening** | `continueListening` (home only) | `/library?tab=in_progress` | non-empty |
| **New releases** | `newReleases` | `/browse?sort=newest` | non-empty |
| **Top rated** | `topRated` | `/browse?sort=top_rated` | non-empty |
| **{genre.name}** | `genreRows[i]` | `/browse?genre={genre.slug}` | non-empty (the API already filters) |

**Tile play**
- Every tile gets `onPlay`.
- Catalogue tiles → `playBook({ slug })`. Signed out, this opens the S3 gate with reason `play`, and the visitor returns to `/` after signing up.
- Continue-listening tiles → `playBook({ slug: item.book.slug }, { chapterId: item.chapterId, positionSec: item.positionSec })`.
- The tile's hover button label is **Play {title}**, or **Resume {title}** in Continue listening.

## Data

| Endpoint | Auth | Fields used |
|---|---|---|
| `GET /api/home` | optional (cookie forwarded on the server) | `continueListening[]: { book: BookCard, chapterId, positionSec }` · `newReleases: BookCard[]` · `topRated: BookCard[]` · `genreRows[]: { genre: { name, slug }, books: BookCard[] }` |
| `GET /api/me` (server, `getServerMe`) | session | `user.name` (greeting), signed-in check |
| `BookCard` fields | — | `slug`, `title`, `authorName`, `coverUrl` |

Each row holds at most 12 books, the API's `ROW` constant.

**Fetching:**
1. `page.tsx` (server) calls `getServerMe()`.
2. It prefetches `qk.home` with a server fetch that forwards cookies (`serverFetchApi<T>(path)` from S2).
3. It passes the result to a client `HomeView` inside a TanStack `HydrationBoundary`.
4. The client `useHome()` (`features/home/api/use-home.ts`) uses the same key, so S6's invalidation of `qk.home` after listening refreshes Continue listening live.

## States

| State | Landing | Home |
|---|---|---|
| Loading | Server-rendered, so no skeleton on first load. If the client refetches with no data, 3 `BookRow`s of 6 `BookTileSkeleton`s, with the row titles shown as 160px skeleton bars. | Same. The greeting is server-rendered. |
| Empty catalogue (all arrays empty) | Hero without covers, then `EmptyState`: **No books yet** / **Books will appear here as soon as they're published.** No action. The closing band stays. | `EmptyState` **No books yet** / same body. With `<Can anyOf={["book:create"]}>`, action **Add a book** → `/admin/books/new`. |
| No Continue listening | — | The row is hidden. No empty message; the catalogue rows follow. |
| Error (`/api/home` failed) | Hero renders (static). In place of the rows: `SectionError` **We couldn't load books. Try again.** with retry → `refetch()`. | Greeting renders, then the same `SectionError`. |
| Success | Rows render. | Rows render. |

## Done when

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** the checks for "no hero" when signed in and for the cover cluster no longer apply.

1. Vitest (`HomeView` with MSW `/api/home`):
   - Signed-out props render the hero h1 "Great books, read aloud." and rows in the table order.
   - Signed-in props render "Welcome back, Ada" and no hero.
   - Continue listening is hidden when empty.
   - Genre row "Show all" `href` is `/browse?genre=science-fiction`.
   - The cover cluster is hidden with fewer than 4 covers.
   - Error → "We couldn't load books." and the retry refetches.
   - Empty catalogue → "No books yet".
   - The "Add a book" action shows only with `book:create`.
2. Playwright:
   - Signed out, `/` shows the hero and the "New releases" row with demo books. Clicking a tile's **Play** opens "Sign up to start listening", and **Sign up free** goes to `/sign-up?returnTo=%2F`.
   - `E2E_USERS.listener` sees "Welcome back, Ada" and no hero. After playing a book for 16s and returning to `/`, "Continue listening" contains it.
   - "Browse books" moves focus to the first row heading.
3. Lighthouse (manual, landing, desktop): Accessibility ≥ 95. LCP element is the hero h1 or a cover, not a spinner.
4. At 390 and 320px there is no horizontal page scroll, rows scroll inside themselves, and axe is clean in both themes.

## Open questions

1. **Continue-listening progress bars.** Design system §8.3 shows a progress bar on these tiles, but `ProgressItem` only has `chapterId` and `positionSec`, not the chapter offsets needed for a whole-book fraction. Until the API adds a fraction (for example `progressFraction` on `ProgressItem`), tiles show no bar. Their play button reads **Resume {title}**.
