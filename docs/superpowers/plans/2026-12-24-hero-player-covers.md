# Hero, Player and Covers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the home hero and the full player a cover-led look, on top of designed covers for books without art.

**Architecture:** Two shared components, `BookCover` and `CoverBackdrop`, are built first. The hero and the player compose them. Surfaces on a backdrop use one CSS class that re-points the colour tokens, so existing buttons and sliders work unchanged.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS v4, shadcn/ui (carousel, on embla-carousel-react), Zustand, Vitest, Playwright.

**Spec:** docs/superpowers/specs/frontend/2026-12-24-hero-player-covers-design.md

## Global Constraints

- Work in `apps/web` only. No API changes. The only new dependency is what `pnpm shadcn:add carousel` brings.
- Icons come from `lucide-react`; UI primitives come from the shadcn CLI. Do not hand-write copies.
- Text on a backdrop meets WCAG AA over any cover, including a pure white one.
- The hero never advances by itself. Reduced motion is respected.
- No sideways page scroll at 320px. Touch targets are at least 44px, except carousel dots (at least 24px).
- Every page has exactly one `<h1>`. Light and dark themes both work.
- Do not change the bottom bar or mini player layout, or the layouts of browse, library, auth or admin.
- Run only the tests named in the task, plus `pnpm typecheck` and `pnpm lint` in `apps/web`. Never the full suite.
- Never commit `.claude/settings.local.json` or `.mcp.json`. Stage files by name.
- Plain English in comments and copy, matching the existing style.

## Review Focus

- The book changes quickly several times: the backdrop ends on the last one, with no stuck layers (Task 1).
- Titles of 200 characters, one unbroken word, or non-Latin text: covers, hero and player neither overflow nor crash (Tasks 1, 2, 3).
- Exactly one featured book: no dots or arrows, and nothing to swipe (Task 2).
- Focus never lands on a cover that is swiped out of view (Task 2).
- A short, wide window such as 900x500: every full-player control can be reached by scrolling (Task 3).

---

### Task 1: Designed covers, backdrop and corner radius

**Files:**
- Create: `components/book/book-cover.tsx`, `components/book/cover-palette.ts`, `components/book/cover-backdrop.tsx`
- Test: `components/book/book-cover.test.tsx`, `components/book/cover-backdrop.test.tsx`
- Modify: `app/globals.css`, `components/book/book-tile.tsx`, `features/books/components/book-hero.tsx`, `features/library/components/library-tile.tsx`, `features/player/components/player-controls.tsx` (`PlayerCover`), `features/admin-books/components/cover-thumb.tsx`, `app/dev/design/page.tsx`

**Interfaces (produces):**
- `type CoverSource = { title: string; authorName: string; coverUrl: string | null }`
- `coverPalette(seed: string): { background: string; foreground: string; accent: string }`: at least 8 palettes, picked by a stable string hash.
- `<BookCover book={CoverSource} size="thumb" | "tile" | "large" sizes={string} preload?: boolean className?: string />`: a square with `overflow-hidden`. The caller sets the width. Decorative (`alt=""`, `aria-hidden` on the designed cover).
- `<CoverBackdrop book={CoverSource} className?: string />`: `absolute inset-0`, `aria-hidden`, no pointer events. The parent must be `relative isolate`.
- CSS class `cover-surface`: goes on the parent of a `CoverBackdrop` and re-points colour tokens for its descendants.

- [ ] **Step 1: Write failing tests**
  - `coverPalette`: same seed gives the same palette; 40 different titles give at least 5 palettes; every palette's `foreground` on `background` has a contrast ratio of at least 4.5 (compute it in the test).
  - `BookCover`: with `coverUrl` it renders an image and no `cover-fallback`; without, `data-testid="cover-fallback"` holds the title (`font-serif`, `break-words`, clamped) and the author; `size="thumb"` shows only the title's first letter, upper-cased and safe for non-Latin and emoji text; an empty title does not throw.
  - `CoverBackdrop`: is `aria-hidden`; after rerendering quickly with books A, B, C, the current layer is C and old layers are removed once the fade ends (at most 2 layers at any time).
- [ ] **Step 2: Run them, expect failure:** `pnpm vitest run components/book`
- [ ] **Step 3: Implement the covers.** The designed cover is a flat palette colour with one simple geometric motif in `accent` (CSS or inline SVG, chosen from 3 or 4 by the same hash), the title in the serif, and the author below. It should look like a designed paperback, not a placeholder. Keep the `data-testid="cover-fallback"` hook.
- [ ] **Step 4: Implement the backdrop.** A `next/image` with `sizes="64px"`, `object-cover`, scaled up and blurred, under a black scrim of at least 70%. A book without art uses its palette colours under the same scrim. Layers crossfade over 600ms.
- [ ] **Step 5: Add tokens in `globals.css`.** `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, and new `--radius-cover: 12px` (`rounded-cover`). `cover-surface` sets light text (`--foreground`, `--muted-foreground`, `--subtle-foreground`), borders, inputs, ring, hover surfaces, destructive and primary so that each meets AA (4.5 for text, 3 for controls) on `#4d4d4d`, the lightest the scrim allows. It behaves the same in both themes. Menus and dialogs opened from it are portals and keep the page theme.
- [ ] **Step 6: Use `BookCover`** in all five places listed and remove their own fallback markup. Tiles and large covers use `rounded-cover`; thumbs under 64px use `rounded-sm`. Keep the tile's hover lift and add a soft shadow on hover. Tile text heights must not change, so skeletons still match. The unavailable library tile stays faded and grey. Show both components on `/dev/design`.
- [ ] **Step 7: Run** `pnpm vitest run components/book features/books features/library features/player features/admin-books`, then `pnpm typecheck` and `pnpm lint`. All pass.
- [ ] **Step 8: Commit:** `feat(web): designed covers for books without art, and a cover backdrop`

### Task 2: Home hero

**Files:**
- Create: `components/ui/carousel.tsx` (by `pnpm shadcn:add carousel`), `features/home/components/home-hero.tsx`, `features/home/components/featured-books.tsx`, `features/home/featured.ts`
- Delete: `features/home/components/landing-hero.tsx`, `cover-cluster.tsx`, `home-greeting.tsx` (move `SIGN_UP_HREF` to `features/home/links.ts`)
- Modify: `features/home/components/home-view.tsx`, `closing-band.tsx`
- Test: `features/home/featured.test.ts`, `features/home/home-view.test.tsx`, `features/home/home-page.test.tsx`, `e2e/home.spec.ts`

**Interfaces:**
- Consumes: `BookCover`, `CoverBackdrop`, `cover-surface`, `rounded-cover` from Task 1; `PlayControl`, `Start` from `catalogue-rows.tsx`.
- Produces: `type Featured = { book: BookCard; start?: Start }`; `featuredBooks(data: HomeData | undefined, signedIn: boolean): Featured[]`; `<HomeHero me={Me | null} data={HomeData | undefined} pending={boolean} play={PlayControl} />`.

- [ ] **Step 1: Write failing tests**
  - `featuredBooks`: signed in with progress returns only the first `available` item, with its `start`; signed in without progress and signed out both return the first 5 of `newReleases`; signed out ignores `continueListening`; `undefined` or an empty catalogue returns `[]`.
  - `HomeView`: the visitor `h1` is still named "Great books, read aloud."; the signed-in `h1` is still "Welcome back, Ada" (or "Welcome back").
  - Pressing the hero button (visible text "Listen", accessible name `Listen to {title}`) calls `playBook({ slug })`. In resume mode (visible "Resume", name `Resume {title}`) it calls `playBook({ slug }, start, { resume: true })`. Only the hero button shows loading when it was the one pressed (row id `hero`).
  - With several books, choosing the dot `Show {title}` updates the title, author and button; the current dot has `aria-current="true"`. Swiped-out covers are `inert`.
  - With one book there are no dots or arrows. With none, the headline stays and no carousel renders. While pending, a cover-sized skeleton reserves the space.
  - Keep the existing tests for rows, error, empty, "Browse books" focus and scroll, and key warnings. Replace only the cover-cluster ones and heading-order expectations that change.
- [ ] **Step 2: Run them, expect failure:** `pnpm vitest run features/home`
- [ ] **Step 3: Implement.** The carousel holds covers only, each a link to its book. Title, author and button sit outside it and follow the selected cover, so there is one DOM order: headline, carousel, details, dots. Desktop places these with CSS grid. The featured title is a paragraph, not a heading, so the heading order stays headline, rows, band.
  - Embla options: `align: "center"`, no loop, no autoplay, and `breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } }`. The next cover peeks in at the edge.
  - Phone: cover about 60vw, at most 280px; the start of the "New releases" heading should be visible at 390x844. Desktop: cover about 360px, arrows for fine pointers only.
  - "Browse books" and "Create free account" are for visitors and hidden below `md`. "Create free account" stays in the closing band at every size.
  - The hero title is clamped to 2 lines with `break-words`, and its space is reserved so swiping never moves the page.
  - The catalogue sits on a `rounded-t-3xl bg-background` sheet that overlaps the hero by 24px. Keep `id="catalogue"`, `tabIndex`, `aria-busy` and `scroll-mt`.
- [ ] **Step 4: Run** `pnpm vitest run features/home`, `pnpm typecheck`, `pnpm lint`. All pass.
- [ ] **Step 5: Update `e2e/home.spec.ts`** for the changes ("Browse books" is desktop only; the hero's Listen button opens the sign-up gate on both projects; tile play buttons are still scoped to their row) and run `pnpm playwright test e2e/home.spec.ts`. All pass, including axe in both themes and no sideways scroll at 320 and 390.
- [ ] **Step 6: Commit:** `feat(web): home hero features books on their cover colour`

### Task 3: Full-screen player

**Files:**
- Modify: `features/player/components/expanded-player.tsx`, `features/player/components/player-controls.tsx` (only if a control needs a class)
- Test: `features/player/components/player-ui.test.tsx`, `e2e/player-layout.spec.ts`, `e2e/player.spec.ts`

**Interfaces:**
- Consumes: `BookCover` (through `PlayerCover`), `CoverBackdrop`, `cover-surface` from Task 1; `wantsPlayback`, `currentChapter`, `setExpanded` from the store.
- Produces: `ExpandedPlayer` keeps its props, the dialog name "Player" and `data-player-surface`.

- [ ] **Step 1: Write failing tests**
  - Desktop and phone: the expanded dialog has a `cover-surface` and fills the viewport (class `h-dvh`, no `w-[420px]`).
  - The Chapters button shows "Chapters" and "{n}. {chapter title}", its accessible name contains "Chapters", and it calls `onOpenChapters`.
  - The cover wrapper has `data-playing="true"` while playing and `"false"` when paused.
  - A failed chapter shows "Couldn't play · Try again" in the full player, and pressing it retries.
  - A 200-character title renders clamped to 3 lines with `break-words`.
- [ ] **Step 2: Run them, expect failure:** `pnpm vitest run features/player`
- [ ] **Step 3: Implement.** The sheet slides from the bottom at both sizes, `h-dvh w-full max-w-none`, no border.
  - Phone order: top row (collapse, close), cover, title and author, seek and times, transport, speed / sleep / bookmark, Chapters button.
  - From `md`: two columns centred in a container of about 1040px, cover left (up to 420px), everything else right, with volume. The backdrop stays put while the content scrolls.
  - The cover is `scale-100` while playing and `scale-95` when paused, over `duration-slow`.
  - All controls that exist today stay, with the same names.
- [ ] **Step 4: Run** `pnpm vitest run features/player`, `pnpm typecheck`, `pnpm lint`. All pass.
- [ ] **Step 5: Extend `e2e/player-layout.spec.ts`:** at 900x500 and 390x844, every control in the Player dialog can be scrolled into view, nothing overflows sideways, and axe is clean in the dialog. Run `pnpm playwright test e2e/player-layout.spec.ts e2e/player.spec.ts`. All pass.
- [ ] **Step 6: Commit:** `feat(web): full-screen player on the cover's colour`
