# P3 Book page (`/books/[slug]`)

**Piece id:** P3 · **Needs:** S4, S5, S6 · **Route:** `app/(main)/books/[slug]/page.tsx`
**Read with:**
- [S2](../shared/s2-api-auth.md): types `BookDetail`, `ProgressRow`, `Bookmark`, `ReviewDto`; `qk`, `serverFetchApi`
- [S3](../shared/s3-layout.md): `useRequireListener`
- [S6](../shared/s6-player.md): `usePlayBook`, `usePlayer`
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §9 (book page, bookmarks, reviews)
- [Research](../2026-12-24-competitor-research.md): P4–P7, P14

## Purpose and audience

The book page is where someone decides to listen and starts. It shows:
- cover, title, author, narrator, length, genres and rating
- one primary action: **Start listening**, **Resume** or **Listen again**
- **Add to library**
- the description and the chapter list
- the listener's bookmarks for this book
- reviews, with the listener's own review form

| Audience | Differences |
|---|---|
| Signed out | Everything is visible. Play, Add to library and Rate open the S3 gate. No bookmarks section. |
| Listener | Resume state, library toggle, bookmarks, own review. |
| Moderator (`review:delete:any`) | Plus **Remove review** on other people's reviews. |

## Wireframes

> **Superseded by [the 2026-12-24 hero, player and covers design](../2026-12-24-hero-player-covers-design.md):** the cover's radius is 12px, not 4px.

**Desktop (≥ lg)**
```
 48px
 ┌──────────────────┐   FICTION · HISTORY                      (label style links → /browse?genre=…)
 │                  │   The Count of Monte Cristo              (h1 serif)
 │      cover       │   by Alexandre Dumas                     (body-lg; "by" muted)
 │   4 columns,     │   Narrated by David Clarke               (small; "Narrated by" muted)
 │   max 360px,     │   ★ 4.7 (1,204)
 │   radius 4,      │
 │   book shadow    │   ( ▶ ) Resume · Ch. 4, 12:04     [ + Add to library ]
 │                  │    PlayButton lg + text button      secondary
 └──────────────────┘
                        NARRATOR      │ LENGTH     │ LANGUAGE │ RELEASED │ CHAPTERS
                        David Clarke  │ 47 h 2 min │ English  │ 1844     │ 117
 64px
                        About this book                          (h2)
                        Description text, max 68ch, 6 lines …
                        Show more
 64px
                        Chapters                                 (h2)
                        1   Marseilles: The Arrival        32:10
                     ▌  4   The Plot                ▶ Now   45:00   ← current chapter if in progress
                        …   (first 20 shown, then [Show all 117 chapters])
 64px
                        Your bookmarks                           (h2; signed in only)
                        Ch. 4 · 12:04   "Edmond meets the abbé"   Play  ⋯
 64px
                        Reviews                                  (h2)
                        4.7  ★★★★★   1,204 ratings
                        ┌ Your review ─────────────────────────┐   (form; signed in)
                        │ ☆☆☆☆☆   [ textarea ]   [Post review]  │
                        └──────────────────────────────────────┘
                        Paras L. ★★★★☆ · 12 Mar 2026
                        Review text …                                  ⋯ (moderator)
                        [Show more reviews]
```
The sections below the hero line up with the details column (column 5 onwards). The left 4 columns stay empty below the cover, so the text reads as one calm column.

**Phone (< md)**
```
 24px
        ┌───────────┐
        │  cover    │  240px, centred
        └───────────┘
 FICTION · HISTORY
 The Count of Monte Cristo         (h1 phone size)
 by Alexandre Dumas
 Narrated by David Clarke
 ★ 4.7 (1,204)
 [ ▶  Resume · Ch. 4, 12:04      ]  full-width primary button (PlayButton md inside)
 [ + Add to library             ]  full-width secondary
 NARRATOR │ LENGTH                  metadata strip as 2-col grid
 LANGUAGE │ RELEASED
 About this book … sections stacked, 48px apart
```

## Components and copy

**Hero**

| Element | Copy and behaviour |
|---|---|
| `<title>` / meta | `{title} by {authorName} · Earmark`. Description: the first 160 characters of `description` (or **Listen to {title} by {authorName} on Earmark.**). Open Graph image: `coverUrl`. |
| Genres line | Genre names joined by ` · ` in the `label` style, each linking to `/browse?genre={slug}`. Hidden if there are none. |
| Author | **by {authorName}**, the word "by" in `--muted-foreground`. |
| Narrator | **Narrated by {narrator}**. Omitted when `null`. |
| Rating | `Rating` (S1). `ratingCount 0` → **No ratings yet**. |
| Primary action (one `<button>` containing a PlayButton visual and text) | See the table below. |
| Library toggle | Not saved: **Add to library** (`Plus` icon). Saved: **In your library** (`Check` icon, `aria-pressed="true"`). Clicking toggles optimistically. On error it reverts and shows a toast. Signed out → gate `save`. |
| MetadataStrip | **NARRATOR** (if any) · **LENGTH** `formatDuration(totalDurationSec)` · **LANGUAGE** (`en` → English through `lib/languages.ts`; unknown code → upper-cased code) · **RELEASED** `publishedYear` (if any) · **CHAPTERS** `chapters.length` |

**Primary action states**

| State | Text | Action |
|---|---|---|
| No progress | **Start listening** | `playBook(book)` |
| In progress (`completedAt === null`) | **Resume · Ch. {order}, {formatClock(positionSec)}** | `playBook(book)`, which resumes from progress |
| Completed | **Listen again** | `playBook(book, { chapterId: chapters[0].id, positionSec: 0 })` |
| This book is playing | **Pause** | `usePlayer().pause()` |
| This book is loaded and paused, loading or failed | **Resume** | `usePlayer().play()`. A loaded book is judged by the player: only `ended` offers **Listen again**, whatever cached progress says. |
| `accessLevel === "PREMIUM"` | **Not available yet** (disabled, `Lock` icon), with caption below: **This book isn't available to stream yet.** | none |
| No chapters | **No audio yet** (disabled) | none |

**About this book**
- h2 **About this book**.
- Text from `description`, with newlines preserved as paragraphs.
- When it is taller than 6 lines, it clamps with the toggle **Show more** / **Show less** (`aria-expanded`).
- The section is omitted when `description` is null.

**Chapters**
- h2 **Chapters**.
- An ordered list. Each row is one button: `aria-label="Play chapter {order}: {title}"`. It shows the order (tabular, muted), the title, and the duration (`formatClock(durationSec)`, or `—` when 0).
- The current chapter (from progress or from the loaded player) gets the `--accent` background, a 2px `--primary` left bar, `aria-current="true"` and a caption **Now** (when playing) or **Last played**.
- Clicking a row → `playBook(book, { chapterId, positionSec: 0 })`.
- More than 20 chapters → the first 20 show, followed by **Show all {n} chapters**.

**Your bookmarks** (signed in only)
- h2 **Your bookmarks**.
- Each row:
  - **Ch. {order} · {formatClock(positionSec)}**, then the note in `small` (or nothing).
  - **Play** (ghost sm) → `playBook(book, { chapterId, positionSec })`.
  - A `⋯` menu (`aria-label="Bookmark options"`) with **Edit note** (inline Textarea + **Save** / **Cancel**, 500 characters maximum) and **Delete bookmark** (deletes immediately, toast **Bookmark deleted.**).
- Empty: `small` muted **No bookmarks yet. Use the bookmark button in the player to mark a moment.**

**Reviews**
- h2 **Reviews**.
- Summary: `formatRating(ratingAvg)` in `h2` size, then 5 stars (filled to the nearest half, `aria-hidden`), then **{formatCount(ratingCount)} ratings** (**1 rating** for one) (sr-only text: **Rated {avg} out of 5 from {count} ratings**). Zero ratings → summary hidden.
- **Your review form** (signed in, no review yet, or editing):

  | Part | Detail |
  |---|---|
  | Star input | `role="radiogroup"` `aria-label="Your rating"`, 5 radios labelled **1 star** … **5 stars**, 32px targets, arrow keys move. |
  | Textarea | Label **Review (optional)**, max 2000 characters, counter. |
  | Submit | **Post review** (new) / **Save review** (editing). Disabled until a rating is chosen. Error under the stars: **Choose a rating.** |
  | Saved review | Shown like the others, at the top, labelled **Your review**, with **Edit** and **Delete** (Delete → confirm dialog **Delete your review?** / **This can't be undone.** / **Delete review** destructive + **Cancel**). |

- Signed out: a secondary button **Rate this book** → gate `review`.
- Review item:
  - **{user.name}** (`small` 500), stars (`aria-label="{rating} out of 5 stars"`), date `updatedAt` formatted `d MMM yyyy` (`Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })`).
  - Body in `body`, max 68ch. A null body shows just the rating.
  - Avatar 32px (`user.image` or initials).
- Moderator: a `⋯` menu on others' reviews → **Remove review** → dialog **Remove this review?** / **It will be deleted for everyone. This can't be undone.** / **Remove review** (destructive) + **Cancel**.
- Pagination: 10 per page. **Show more reviews** (secondary) while `nextCursor` is set.
- Empty: **No reviews yet** / **Be the first to share what you thought.** (`EmptyState` without an action; the form above serves as the action).

## Data

| Endpoint | Auth | Fields / body |
|---|---|---|
| `GET /api/books/:slug` | public | `BookDetail`: `id`, `slug`, `title`, `authorName`, `narrator`, `coverUrl`, `totalDurationSec`, `ratingAvg`, `ratingCount`, `accessLevel`, `description`, `language`, `publishedYear`, `genres[]`, `chapters[]` (`id`, `title`, `order`, `durationSec`). 404 `BOOK_NOT_FOUND` → `notFound()`. Prefetched on the server with `serverFetchApi`. |
| `GET /api/progress/:bookId` | session | `progress: ProgressRow \| null` (`chapterId`, `positionSec`, `completedAt`) |
| `GET /api/library/:bookId` | session | `saved: boolean` |
| `PUT` / `DELETE /api/library/:bookId` | session | → `{ saved: true }` / 204. 404 `BOOK_NOT_FOUND` |
| `GET /api/bookmarks?bookId=` | session | `bookmarks: Bookmark[]` (sorted by chapter order and position) |
| `PATCH /api/bookmarks/:id` | session | `{ note: string \| null }` |
| `DELETE /api/bookmarks/:id` | session | 204 |
| `GET /api/reviews?bookId=&cursor=&limit=10` | public | `Paginated<ReviewDto>` |
| `GET /api/reviews/mine/:bookId` | session | `review: ReviewDto \| null` |
| `PUT /api/reviews/:bookId` | session | `{ rating: 1..5, body?: string (≤ 2000) }` → `review`. 429 when rate-limited (10 per 60s) → toast with the API message. |
| `DELETE /api/reviews/:bookId` | session | own review, 204 |
| `DELETE /api/reviews/id/:reviewId` | `review:delete:any` | 204 |

**Invalidation:**
- After a review write: `qk.reviews.list(id)`, `qk.reviews.mine(id)`, `qk.books.detail(slug)` (rating changes) and `qk.home`.
- After a library toggle: `qk.library.saved(id)` and `qk.library.shelf("saved")`.
- After a bookmark change: `qk.bookmarks(id)`.

## States

| Section | Loading | Empty | Error |
|---|---|---|---|
| Hero and metadata | Server-rendered, no skeleton | — | 404 → not-found page. Other errors → the `(main)` error boundary. |
| Own review (signed in) | Skeleton block while loading | the form | `SectionError` **We couldn't load your review.** with Try again. Never the blank form: posting from it would erase the old text. |
| Primary action (signed in) | While progress loads: the button shows **Start listening** at 60% opacity with `aria-busy`, and clicks wait for the data | — | Progress error → behaves as no progress |
| Library toggle | Disabled skeleton width until known | — | Toast, revert |
| Bookmarks | 2 skeleton rows | copy above | `SectionError` **We couldn't load your bookmarks.** |
| Reviews | 3 skeleton review blocks | copy above | `SectionError` **We couldn't load reviews.** |
| Review submit | Button `loading` | — | Inline under the form, using the API message |

## Done when

1. Vitest (`BookView` with fixtures):
   - Primary action text for each state in the table: no progress, in progress → "Resume · Ch. 2, 5:00", completed, playing → "Pause", premium (disabled, with the caption), no chapters.
   - Signed-out Add to library opens "Sign up to keep a library".
   - The library toggle is optimistic and reverts on 500.
   - The narrator column is omitted when null. RELEASED is omitted when `publishedYear` is null.
   - Chapter rows have the labels "Play chapter 1: Static" and call `playBook` with `{ chapterId, positionSec: 0 }`.
   - Duration 0 renders "—".
   - Over 20 chapters shows "Show all 117 chapters".
   - Bookmark Play calls `playBook` with its position. Edit note sends PATCH. Delete sends DELETE and the toast "Bookmark deleted.".
   - The review form needs a rating ("Choose a rating.").
   - Posting sends PUT `{ rating: 4, body: "…" }` and invalidates the keys.
   - The moderator sees "Remove review" on others' reviews but not on their own. A listener never sees it.
   - A 429 on posting shows a toast.
   - The description clamps and toggles.
2. Playwright:
   - Signed out, `/books/the-silent-signal` shows the title, chapters and "No reviews yet". Play opens the gate.
   - The listener plays chapter 2 from the list, the bar shows "Ch. 2", reloads, and the primary button reads "Resume · Ch. 2, …".
   - The listener posts a 5-star review, which appears as "Your review", and the rating summary updates.
   - The moderator removes the listener's review.
   - `/books/does-not-exist` → 404.
3. axe is clean (both themes). At 390px the layout matches the phone wireframe with no horizontal scroll. The star radiogroup works with arrow keys.

## Open questions

None.
