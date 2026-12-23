# P2 Browse and search (`/browse`)

**Piece id:** P2 · **Needs:** S4, S5 (S6 for tile play) · **Route:** `app/(main)/browse/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.2 (search input), §8.3 (grid tiles), §8.7 (chips), §9
- [S2](../shared/s2-api-auth.md): `client`, `unwrap`, `qk.books.list`, `qk.genres`, `Genre`
- [S6](../shared/s6-player.md): `usePlayBook`
- [Index](../README.md): open question 3 (languages)
- [Research](../2026-12-24-competitor-research.md): P10, P11

## Purpose and audience

Browse lets anyone (signed in or not) find a book by text or narrow the catalogue by genre, language and length, sorted by relevance, newest or top rated (platform spec §9). Filter state lives in the URL, so results can be shared and survive reload. Results load more as you scroll.

## Wireframes

**Desktop (≥ lg)**
```
 48px
 Browse                                                       (h1 serif)
 [🔍 Search by title, author or narrator                 ×]   full width, 48px tall
 24px
 Genre ▾   Language ▾   Length ▾                         Sort: Newest ▾
 (secondary sm buttons opening popovers)                 (Select, right aligned)
 16px
 Results for "dune"  ·  ✕ Fiction  ✕ English  Clear all          ← only when q or filters active
 24px
 [tile][tile][tile][tile][tile][tile]      grid: 6 cols ≥ xl, 4 lg, 3 md, 2 phone; 24px gap (16 phone)
 [tile][tile][tile][tile][tile][tile]      tiles in "grid" size, title 2 lines + author
 …                                          infinite: next page when the sentinel is 600px from view
 [ Load more ]                              secondary button, always present while nextCursor ≠ null
```

**Phone (< md)**
```
 Browse
 [🔍 Search …                  ×]
 [⚙ Filters (2)]        Sort: Newest ▾        ← Filters opens a bottom Sheet
 ✕ Fiction ✕ English  Clear all               (chips scroll sideways)
 [tile][tile]
 [tile][tile]
 …
```

**Filters sheet (phone) / popovers (desktop)**
```
Genre                      Language             Length
(○) Any genre              (○) Any language     (○) Any length
( ) Fiction  12            ( ) English          ( ) Under 3 hours
( ) History   4            ( ) German           ( ) 3 to 10 hours
…   (bookCount, muted)     …                    ( ) Over 10 hours
                                   phone sheet footer: [Show results] primary, full width
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **Browse · Earmark**. With `q`: **"{q}" · Browse · Earmark** |
| h1 | **Browse** |
| Search | Placeholder **Search by title, author or narrator**. `aria-label="Search books"`, `type="search"`. A clear button `×` (`aria-label="Clear search"`) appears when there's text. Typing updates `q` in the URL after a 300ms debounce (history `replace`). Enter commits immediately. Autofocus when the URL has `focus=search`; the param is then removed. |
| Genre | Radio list (`RadioGroup`) inside a Popover (desktop) or the Sheet (phone). The first option is **Any genre**. Options come from `GET /api/genres`, label **{name}**, with the count `{bookCount}` muted on the right. Value = `genre.slug`. Trigger label: **Genre** or the selected genre name. |
| Language | **Any language**, then the fixed list from `lib/languages.ts`: English `en`, German `de`, French `fr`, Spanish `es`, Italian `it`, Portuguese `pt`, Dutch `nl`. Trigger: **Language** or the selected name. |
| Length | **Any length**, **Under 3 hours** (`short`), **3 to 10 hours** (`medium`), **Over 10 hours** (`long`). These are the buckets from `LENGTH_BUCKETS` in `@audiobook/shared`. Trigger: **Length** or the selected label. |
| Sort | Select with label **Sort**. Options **Relevance** (`relevance`, only when `q` is non-empty), **Newest** (`newest`), **Top rated** (`top_rated`). URL omits `sort` → the select shows **Relevance** if `q`, else **Newest** (matches the API default). |
| Active filter chips | Each active filter is a chip with `X` icon, `aria-label="Remove filter {label}"`. Then the link-button **Clear all** (clears `q`, `genre`, `language`, `length` and `sort`). The heading text **Results for "{q}"** shows only with `q`. |
| Filters button (phone) | **Filters**, with the count of active filters in brackets: **Filters (2)**. |
| Sheet footer (phone) | **Show results** closes the sheet. Filters apply immediately as they change; the button only closes. |
| Load more | **Load more** (secondary). While fetching: `loading`. Under it, when `nextCursor` is null and there are results: caption **That's everything.** |
| Tile play | `onPlay={() => playBook({ slug })}`. Signed out → gate. |

**URL params (nuqs)**

| Param | Parser |
|---|---|
| `q` | string, trimmed, max 200 |
| `genre` | string |
| `language` | literal from the list |
| `length` | literal `short \| medium \| long` |
| `sort` | literal `relevance \| newest \| top_rated` |
| `focus` | literal `search`, one-shot |

Unknown values parse as absent. Filter changes use `history: "push"`. Typing uses `replace`.

## Data

| Endpoint | Query / fields |
|---|---|
| `GET /api/books` | `q?`, `genre?` (slug), `language?`, `length?`, `sort?`, `cursor?`, `limit=24` → `Paginated<BookCard>`: `items[]` (`slug`, `title`, `authorName`, `coverUrl`), `nextCursor` |
| `GET /api/genres` | → `genres: Genre[]` (`name`, `slug`, `bookCount`). Only genres with published books, because `all` is not passed. |

`useBookSearch(params)` is `useInfiniteQuery({ queryKey: qk.books.list(params), initialPageParam: undefined, getNextPageParam: last => last.nextCursor ?? undefined })`. `useGenres()` is `useQuery(qk.genres(false))`.

## States

| State | Behaviour |
|---|---|
| Initial load | Grid of 12 `BookTileSkeleton`s (grid size). Filter controls render immediately, and the genre list shows 5 skeleton lines inside its popover until loaded. |
| Refetch on filter change | Keep the previous results visible at 50% opacity (`placeholderData: keepPreviousData`) with `aria-busy="true"` on the grid. No skeleton flash. |
| Empty with q or filters | `EmptyState` **No books match** / **Try a different search or remove a filter.** / action **Clear filters** |
| Empty catalogue (no q or filters, 0 items) | `EmptyState` **No books yet** / **Books will appear here as soon as they're published.** |
| Error (first page) | `SectionError` **We couldn't load results.** → retry |
| Error (next page) | Under the grid: caption **We couldn't load more books.** + **Try again** (`fetchNextPage`) |
| Genres error | The Genre control shows **Couldn't load genres** inside its popover with **Try again**. The rest of the page works. |
| Success | Grid. Screen readers hear a polite live region **{n} books shown** after each page load (n = total tiles rendered). |

## Done when

1. Vitest:
   - Typing "dune" updates the URL `q=dune` after 300ms (fake timers).
   - Choosing Fiction sets `genre=fiction` and shows the chip "Fiction".
   - The sort select lacks "Relevance" without `q` and shows "Newest" by default.
   - `length=bogus` is ignored.
   - Load more calls the API with the `cursor` from the previous page.
   - Empty with filters → "No books match", and "Clear filters" empties the URL.
   - A next-page error shows "We couldn't load more books.".
   - The live region announces "24 books shown".
2. Playwright:
   - From the navbar, search "signal" → `/browse?q=signal` shows "The Silent Signal".
   - Selecting a genre then reloading keeps the filter.
   - Back button restores the previous filter set.
   - At 390px the Filters sheet opens, a choice applies, and "Show results" closes it.
3. axe is clean with a popover open and with the sheet open. Keyboard: Tab reaches search → filters → sort → tiles.

## Open questions

1. **Language list.** This is index question 3. The fixed list is used until an endpoint exists.
2. **No total result count.** `GET /api/books` returns no total, so the page shows "Results for …" without a number (unlike Audible, P11).
