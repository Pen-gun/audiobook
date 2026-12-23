# P2 Browse and Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/browse` with search, genre, language and length filters, sort, URL-synced state, infinite results and full loading, empty and error states.

**Architecture:** nuqs owns the URL state (`useBrowseParams`). `useBookSearch` is an infinite query keyed by those params, and `useGenres` is a plain query. The page is a client component inside a server `page.tsx` that only sets metadata from `searchParams`.

**Tech Stack:** nuqs 2, TanStack Query 5 (`useInfiniteQuery`, `keepPreviousData`), shadcn Popover, Sheet, RadioGroup and Select, IntersectionObserver.

**Spec:** `docs/superpowers/specs/frontend/pages/p2-browse.md`

## Global Constraints

- `limit=24` per page. Search debounce **300ms**. Infinite trigger when the sentinel is within **600px** (`rootMargin: "600px"`).
- Param names and values are exactly as in the spec's URL table. Length labels: **Under 3 hours / 3 to 10 hours / Over 10 hours**.
- Languages come from `lib/languages.ts` (created here): `[{code:"en",name:"English"},{code:"de",name:"German"},{code:"fr",name:"French"},{code:"es",name:"Spanish"},{code:"it",name:"Italian"},{code:"pt",name:"Portuguese"},{code:"nl",name:"Dutch"}]`.
- Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Special characters in search** (`C++`, `"harbor`, `a & b`, emoji) must round-trip through the URL and reach the API encoded. The API already handles them safely. → Task 1 test `encodes special characters`.
2. **Fast typing:** responses must not arrive out of order. The query key changes and only the latest key renders. → Task 2 test `latest query wins`.
3. **A genre slug in the URL that no longer exists** (`genre=gone`): show the slug in the chip, the API returns empty → "No books match", and "Clear filters" recovers. → Task 2 test.
4. **Infinite scroll double fire:** the sentinel and the button must not fetch the same page twice. Guard with `isFetchingNextPage`. → Task 2 test `no duplicate page fetch`.
5. **Back/forward:** popping history must update the results without re-pushing an entry. nuqs handles this; verify with e2e. → Task 3 e2e `back restores filters`.

---

### Task 1: URL params and data hooks

**Files:** Create `features/search/hooks/use-browse-params.ts`, `features/search/api/use-book-search.ts`, `features/genres/api/use-genres.ts`, `lib/languages.ts`, `features/search/search.test.tsx`.

**Interfaces:**
- Consumes: `client`, `unwrap`, `qk`, `Genre` (S2). `LENGTH_BUCKETS`, `BookCard`, `Paginated` from `@audiobook/shared` (types only).
- Produces: `useBrowseParams(): [BrowseParams, setters]` where `BrowseParams = { q: string | null; genre: string | null; language: LanguageCode | null; length: "short" | "medium" | "long" | null; sort: "relevance" | "newest" | "top_rated" | null }`. `toApiQuery(p: BrowseParams, cursor?: string): Record<string, string>` drops nulls and adds `limit: "24"`. `useBookSearch(p)`. `useGenres()`. `effectiveSort(p): "relevance" | "newest" | "top_rated"`.

- [ ] **Step 1: Write the failing tests:**
  - `toApiQuery drops nulls`: `{ q: "dune", genre: null, … }` → `{ q: "dune", limit: "24" }`.
  - `effectiveSort`: `q` set, sort null → `"relevance"`. `q` null → `"newest"`. An explicit value wins.
  - `ignores invalid length`: URL `?length=bogus` → `length === null`.
  - `encodes special characters`: setting `q` to `a & b "c++"` makes the MSW handler receive exactly that string in `q`.
  - `next page uses cursor`: page 1 `nextCursor: "abc"` → the second call has `cursor=abc`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/search`. Expected: FAIL.
- [ ] **Step 3:** Implement with nuqs `parseAsString`, `parseAsStringLiteral` and `useQueryStates`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): browse params and search hooks`.

### Task 2: Browse page UI

**Files:** Create `app/(main)/browse/page.tsx` (server: `generateMetadata` from `searchParams.q`), `features/search/components/{browse-view,search-field,filter-popover,filters-sheet,active-filters,sort-select,results-grid,load-more}.tsx`. Extend `search.test.tsx`.

**Interfaces:**
- Consumes: `BookTile`, `BookTileSkeleton`, `EmptyState`, `SectionError` (S1). `usePlayBook` (S6). `useMediaQuery` (S3).
- Produces (P4 reuses these): `<ResultsGrid items={BookCard[]} renderTile?={(book: BookCard) => ReactNode} loading={boolean} />` (the responsive grid, with 12 skeletons while loading) and `<LoadMore query={UseInfiniteQueryResult} />` (the 600px sentinel, the **Load more** button and **That's everything.**).

- [ ] **Step 1: Write the failing tests:**
  - `debounced search writes url`: type "dune", advance 299ms → no URL change. Advance 1ms → `q=dune`.
  - `genre chip and clear all`: choose "Fiction" → chip "Fiction" plus the button "Remove filter Fiction". "Clear all" → all params null.
  - `relevance only with query`: with no `q`, the sort options are ["Newest","Top rated"].
  - `latest query wins`: delayed response for "du", fast for "dune" → the grid shows the "dune" fixture.
  - `keeps previous results while refetching`: the grid has `aria-busy="true"` and the old tiles stay.
  - `no duplicate page fetch`: trigger the sentinel and click Load more together → one request for the cursor.
  - `unknown genre`: `?genre=gone` → the chip shows "gone". The API returns empty → "No books match".
  - `empty catalogue`: no params and empty items → "No books yet".
  - `next page error`: page 2 → 500 → "We couldn't load more books." and Try again refetches.
  - `announces count`: the live region reads "24 books shown".
  - `focus param autofocuses and clears`: `?focus=search` → the search input has focus and the URL has no `focus`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement to the spec wireframes (desktop popovers, phone sheet with "Show results").
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): browse page`.

### Task 3: End-to-end

**Files:** Create `e2e/browse.spec.ts`.

- [ ] **Step 1: Write the tests:**
  - `navbar search reaches browse`: type "signal" in the navbar search, press Enter → URL `/browse?q=signal` and the tile "The Silent Signal" is visible.
  - `filter survives reload`: choose a genre, reload, and the chip is still there.
  - `back restores filters`: genre A → genre B → `goBack()` → chip A.
  - `mobile filters sheet` (mobile project): open Filters, pick a length, "Show results" → the chip is visible.
  - `axe clean` with a popover open (desktop) and the sheet open (mobile).
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e browse`. Expected: PASS after the fixes.
- [ ] **Step 3:** Commit `test(web): browse e2e`.
