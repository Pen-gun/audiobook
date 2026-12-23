# P1 Home and Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render `/` as a landing page (hero + real rows + closing band) for signed-out visitors and as home rows for signed-in users, from `GET /api/home`.

**Architecture:** The server `page.tsx` decides the variant with `getServerMe()`, prefetches `qk.home` through a cookie-forwarding server fetch, and hydrates a client `HomeView`. Client `useHome()` shares the key, so the player's invalidations update Continue listening.

**Tech Stack:** Next.js 16 server components, TanStack Query 5 (`HydrationBoundary`, `dehydrate`), S1 book components, S6 `usePlayBook`.

**Spec:** `docs/superpowers/specs/frontend/pages/p1-home.md`

## Global Constraints

- Copy is exactly as in the spec. Row order and "Show all" links are exactly as in the spec's row table.
- Only one `<h1>` per variant: the hero h1 (landing) or the greeting (home).
- Never show a full-page spinner. The first render is server-side.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **API down at render time:** the server prefetch fails, but the page must still render the hero or greeting plus `SectionError`, not the 500 boundary. → Task 1 test `server fetch failure renders section error`.
2. **User name with leading spaces or a single word** (`"  Ada  Lovelace"`, `"Ada"`, `""`) → "Welcome back, Ada" / "Welcome back, Ada" / "Welcome back". → Task 2 test `greeting name parsing`.
3. **Duplicate books across rows** (a book in New releases and in a genre): React keys must be per-row (`${rowKey}-${book.id}`). → Task 2 test `no duplicate key warnings`.
4. **Fewer than 4 covers, or covers that are all null:** the hero layout must not leave a hole. → Task 2 test.
5. **Signed-in user whose session expires between server render and click:** playing must show the gate, not a broken player. This is covered by `usePlayBook` re-checking `me`. → Task 3 e2e `expired session on play shows gate` (clear cookies, then click Play).

---

### Task 1: `useHome` and page wiring

**Files:** Create `features/home/api/use-home.ts`, `features/home/api/fetch-home.ts`. Modify `app/(main)/page.tsx`. Test: `features/home/home-page.test.tsx`.

**Interfaces:**
- Consumes: `getServerMe`, `serverFetchApi` (S2), `qk.home`, `HomeData`, `unwrap`, `client`.
- Produces: `useHome(): UseQueryResult<HomeData>`. `HomeView` props: `{ me: Me | null }`.

- [ ] **Step 1: Write the failing tests:**
  - `server fetch failure renders section error`: with `serverFetchApi` mocked to reject and `/api/home` MSW → 500, render `await Page()` → the text "We couldn't load books." and "Try again".
  - `prefetch hydrates`: with MSW returning a fixture, no client request is made on first render (count handler calls = 0 after mount).
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/home`. Expected: FAIL.
- [ ] **Step 3:** Implement. In `page.tsx`, create a `QueryClient` per request, run `prefetchQuery` inside try/catch (failure leaves the cache empty), then `<HydrationBoundary state={dehydrate(qc)}><HomeView me={me}/></HydrationBoundary>`. Export `generateMetadata`, which returns the landing or home title from the spec.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): home data and page wiring`.

### Task 2: Landing and home views

**Files:** Create `features/home/components/{home-view,landing-hero,cover-cluster,catalogue-rows,closing-band,home-greeting}.tsx`, `features/home/greeting.ts`. Test: extend `home-page.test.tsx`.

**Interfaces:**
- Consumes: `BookRow`, `BookTile`, `BookTileSkeleton`, `EmptyState`, `SectionError` (S1). `Can` (S2). `usePlayBook` (S6).
- Produces: `firstName(name: string): string`. `<CatalogueRows data={HomeData} variant="landing" | "home" />`.

- [ ] **Step 1: Write the failing tests** (MSW fixture: 5 new releases, 2 of them without a cover, 3 top rated, 2 genre rows, 1 continue item):
  - `landing order`: the headings in order are "Great books, read aloud.", "New releases", "Top rated", "Fiction", "History", "Ready when you are.".
  - `home order`: "Welcome back, Ada", "Continue listening", "New releases", …. No "Great books" heading.
  - `greeting name parsing`: `firstName("  Ada  Lovelace") === "Ada"`, `firstName("") === ""`. An empty name renders "Welcome back".
  - `cover cluster needs 4 covers`: with 3 covers the cluster isn't rendered.
  - `show all links`: "Continue listening" → `/library?tab=in_progress`. Genre → `/browse?genre=fiction`.
  - `resume label`: the continue tile button is "Resume {title}".
  - `empty catalogue`: all arrays empty → "No books yet". The "Add a book" link is present only with the `book:create` permission.
  - `no duplicate key warnings`: the same book in two rows produces no `console.error` key warning.
  - `browse books moves focus`: click "Browse books" → the "New releases" heading has focus (`tabIndex={-1}`).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement to the spec wireframes.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): landing and home views`.

### Task 3: End-to-end

**Files:** Create `e2e/home.spec.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `signed out sees hero and rows and gate on play`.
  - `listener sees greeting and continue listening after playing` (uses `the-silent-signal` via the book page Play once P3 exists; until then via `/__test/player` from S6).
  - `expired session on play shows gate`: sign in, load `/`, `context.clearCookies()`, click a tile's Play → "Sign up to start listening".
  - `axe clean both variants` (light and dark), plus `no horizontal scroll at 320` (`document.documentElement.scrollWidth <= 320`).
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e home`. Expected: FAIL until the wiring is complete, then PASS.
- [ ] **Step 3:** Commit `test(web): home e2e`.
