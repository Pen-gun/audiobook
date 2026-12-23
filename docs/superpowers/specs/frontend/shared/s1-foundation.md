# S1 Foundation: scaffold, theme, UI kit, test tooling

**Piece id:** S1 · **Needs:** nothing · **Used by:** every other piece
**Read with:** [Design system](../2026-12-24-design-system.md) (all of it) · [Index](../README.md)

## Purpose and audience

S1 creates `apps/web` and everything later pieces stand on:
- the Next.js app inside the monorepo
- the design tokens, fonts and theme switching
- the restyled shadcn/ui kit and the formatting helpers
- the test tooling (Vitest + MSW, Playwright)
- a `/dev/design` page that renders every token and component in both themes

No end user sees S1 directly. Developers see `/dev/design`, which is the visual check for this piece and the reference for every later piece.

## Scope

**In:**
- `apps/web` package, wired into pnpm and Turborepo
- `app/layout.tsx` (fonts, `ThemeProvider`, skip link, `<html lang="en">`)
- `app/globals.css` (all tokens from design system §2–§6 and §10)
- shadcn/ui components restyled once
- `lib/format.ts` (durations, counts, ratings)
- `lib/utils.ts` (`cn`)
- `components/theme-toggle.tsx`
- `components/book/book-tile.tsx`, `book-row.tsx`, `metadata-strip.tsx`, `rating.tsx`, `play-button.tsx`, `status-badge.tsx` (presentational only, no data fetching)
- Vitest, MSW and Playwright setup
- `app/dev/design/page.tsx`
- `prototype/web` deleted

**Out:** API calls (S2), layouts and nav (S3–S5), the player engine (S6).

## Wireframe: `/dev/design` (desktop; phone stacks everything in one column)

```
┌────────────────────────────────────────────────────────────────────────┐
│ Earmark · design reference                       [Light|Dark|System]  │
├────────────────────────────────────────────────────────────────────────┤
│ Colour                                                                 │
│ [■ background] [■ card] [■ muted] [■ border] [■ input] [■ foreground]  │
│ [■ muted-fg] [■ subtle-fg] [■ primary] [■ accent] [■ destructive] …    │
│ each swatch: 64px square, token name (label style), hex (caption)      │
│                                                                        │
│ Type                                                                   │
│ Display   Stories for the way home            (serif, display)         │
│ H1        The Count of Monte Cristo           (serif, h1)              │
│ H2        Continue listening                  (serif, h2)              │
│ H3        Chapters                            (sans 600, h3)           │
│ Body-lg / Body / Small / LABEL / Caption  one sample line each         │
│                                                                        │
│ Buttons   [Start listening] [Add to library] [ghost] link  [Delete]    │
│           sm / md / lg rows · disabled · loading                       │
│ PlayButton (▶) lg md sm                                                │
│ Inputs    Label / [input] / helper  ·  error example  ·  search input  │
│ Chips     (Fiction) (✓ History) (Poetry)                               │
│ Tabs      Saved  In progress  Finished                                 │
│ Status    ● Draft  ● Pending  ● Published  ○ Archived                  │
│ Rating    ★ 4.7 (1,204)   No ratings yet                               │
│ Metadata strip  NARRATOR │ LENGTH │ LANGUAGE │ RELEASED                │
│ BookRow   "New releases"  6 sample tiles incl. 1 without cover         │
│           + one row in loading state (skeleton tiles)                  │
│ States    Empty example · Section error example                        │
└────────────────────────────────────────────────────────────────────────┘
```

The page only renders when `process.env.NODE_ENV !== "production"`. In production it calls `notFound()`.

## Components and copy

| Component | File | Props (exact) | Notes |
|---|---|---|---|
| `ThemeToggle` | `components/theme-toggle.tsx` | none | A ghost icon button (`Sun`, `Moon` or `Monitor` icon for the current choice) that opens a dropdown with **Light**, **Dark** and **System**, with a check on the active one. `aria-label="Theme"`. Uses `useTheme()` from `next-themes`. Until mounted it renders a same-size placeholder so the icon doesn't flash. |
| `BookTile` | `components/book/book-tile.tsx` | `{ book: BookCard; progress?: number /* 0..1 */; onPlay?: () => void; size?: "row" \| "grid" }` | Design system §8.3. `onPlay` absent → no hover play button. A `null` cover → typographic cover. |
| `BookTileSkeleton` | same file | `{ size?: "row" \| "grid" }` | Square + 2 bars. |
| `BookRow` | `components/book/book-row.tsx` | `{ title: string; href?: string; children: ReactNode; headingId: string }` | Design system §8.4. "Show all" text is fixed: **Show all**. |
| `MetadataStrip` | `components/book/metadata-strip.tsx` | `{ items: { label: string; value: ReactNode }[] }` | Design system §8.5. |
| `Rating` | `components/book/rating.tsx` | `{ avg: number; count: number }` | `count === 0` → **No ratings yet**. |
| `PlayButton` | `components/book/play-button.tsx` | `{ size: "sm" \| "md" \| "lg"; playing: boolean; loading?: boolean; label: string; onClick: () => void }` | `aria-label` is `label` when paused and **Pause** when playing. |
| `StatusBadge` | `components/book/status-badge.tsx` | `{ status: BookStatus }` | Words: **Draft**, **Pending**, **Published**, **Archived**. |
| `EmptyState` | `components/states/empty-state.tsx` | `{ title: string; body: string; action?: ReactNode }` | Design system §9. |
| `SectionError` | `components/states/section-error.tsx` | `{ message: string; onRetry?: () => void }` | Button text **Try again**. |

Formatting helpers (`lib/format.ts`), with exact outputs:

| Function | Input → output |
|---|---|
| `formatDuration(sec)` (tiles and metadata) | `0` → `—` · `59` → `1 min` · `3600` → `1 h` · `75720` → `21 h 2 min` · `2700` → `45 min` |
| `formatClock(sec)` (player and chapters) | `0` → `0:00` · `724` → `12:04` · `3765` → `1:02:45` |
| `formatCount(n)` | `1204` → `1,204` (en-US) |
| `formatRating(avg)` | `4.666` → `4.7` · `4` → `4.0` |
| `durationValueText(pos, total)` (slider `aria-valuetext`) | `(724, 2700)` → `12 minutes 4 seconds of 45 minutes` |

## Data

None. S1 makes no API calls. Sample data for `/dev/design` lives in `app/dev/design/sample-books.ts`, typed as `BookCard[]` from `@audiobook/shared`. The titles are public-domain books (*The Count of Monte Cristo*, *Pride and Prejudice*, *Moby-Dick*, *Frankenstein*, *The Odyssey*, *Middlemarch*), and one sample has `coverUrl: null`.

## States

| State | Where shown |
|---|---|
| Loading | `BookTileSkeleton` row on `/dev/design` |
| Empty | `EmptyState` sample: title **Nothing here yet**, body **This is how an empty section looks.** |
| Error | `SectionError` sample: **We couldn't load this row.** |
| Success | Not applicable |

## Done when

1. `pnpm install && pnpm --filter @audiobook/web dev` serves `http://localhost:3001/dev/design` with no console errors.
2. `/dev/design` matches the wireframe in Light and Dark. Switching to System follows the OS setting. Reloading keeps the choice.
3. `pnpm --filter @audiobook/web test` passes, including the format tests and the `BookTile` tests.
4. `pnpm --filter @audiobook/web test:e2e` passes the smoke test (`/dev/design` loads, the theme toggle switches `html.dark`).
5. `pnpm typecheck` and `pnpm build` pass at the repo root.
6. axe (via `@axe-core/playwright` in the smoke test) reports no violations on `/dev/design` in both themes.
7. Tab order on `/dev/design` shows the focus ring on every control. At 390px there is no horizontal page scroll.
8. `prototype/web` is gone.

## Open questions

None.
