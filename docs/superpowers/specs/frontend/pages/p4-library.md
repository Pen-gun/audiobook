# P4 Library (`/library`)

**Piece id:** P4 · **Needs:** P2, P3 · **Route:** `app/(main)/library/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.3, §8.8 (Tabs), §9
- [S2](../shared/s2-api-auth.md): `getServerMe`, `qk.library.shelf`, `LibraryItemDto`, `ProgressItem`
- [S6](../shared/s6-player.md): `usePlayBook`
- [P2](p2-browse.md): reuses `ResultsGrid` and `LoadMore`
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §9 (Library: Saved / In progress / Finished)

## Purpose and audience

The library is the listener's own shelf, in three tabs: books they saved, books they're part-way through, and books they've finished. Signed-in listeners only. Signed-out visitors are sent to sign-in and come back here afterwards.

## Wireframes

**Desktop**
```
 48px
 Your library                                            (h1 serif)
 Saved    In progress    Finished                        (Tabs, underline style)
 ▔▔▔▔▔
 24px
 [tile][tile][tile][tile][tile][tile]                    grid as in Browse
  Remove   Remove   Remove  …                            (Saved tab only: link-button under each tile)
 [tile▒]  ← unavailable: cover at 40% opacity + grayscale, caption "No longer available"
 [ Load more ]
```

**Phone:** the same, with the tabs full width (each a third) and a 2-column grid.

## Components and copy

| Element | Copy and behaviour |
|---|---|
| `<title>` | **Library · Earmark** |
| h1 | **Your library** |
| Tabs | **Saved** (`saved`) · **In progress** (`in_progress`) · **Finished** (`finished`). URL param `tab` (nuqs literal), default `saved`. A tab change uses history `replace`. Tabs are links-as-tabs (`role="tablist"`), with the panel `role="tabpanel"`. |
| Saved tile | `BookTile` with `onPlay → playBook({ slug })`, plus a link-button **Remove** under it (`aria-label="Remove {title} from library"`). It removes optimistically, with toast **Removed from your library.** and action **Undo** (re-PUTs). |
| In-progress tile | `onPlay → playBook({ slug }, { chapterId, positionSec }, { resume: true })`: a book that is already loaded keeps its place and is not moved back to the saved position. Play label **Resume {title}**. |
| Finished tile | `onPlay → playBook({ slug })`. S6 restarts a completed book from chapter 1. Play label **Listen again {title}**. |
| Unavailable item (`available === false`) | Not a link and no play. Cover is 40% opacity and grayscale. Caption under the author: **No longer available**. On Saved, **Remove** still works, with the toast but without **Undo** (an unavailable book cannot be saved again). |
| Load more | As in P2: **Load more** / **That's everything.** |

## Data

| Endpoint | Query | Returns |
|---|---|---|
| `GET /api/library` | `shelf=saved`, `cursor?`, `limit=24` | `Paginated<LibraryItemDto>`: `items[].book: BookCard`, `addedAt`, `available` |
| `GET /api/library` | `shelf=in_progress` or `finished`, `cursor?`, `limit=24` | `Paginated<ProgressItem>`: `items[].book`, `chapterId`, `positionSec`, `completedAt`, `available` |
| `DELETE /api/library/:bookId` | — | 204 |
| `PUT /api/library/:bookId` (Undo) | — | `{ saved: true }` |

The hook is `useLibraryShelf(shelf)` → `useInfiniteQuery(qk.library.shelf(shelf))`. S6 invalidates `qk.progress.list("in_progress")` after listening, so this page also invalidates `qk.library.shelf("in_progress")` whenever `qk.home` refetches. Simpler: S6's invalidation list gains `["library"]` as a prefix key; this piece adds it to `use-progress-sync.ts`.

## Guard

`page.tsx` (server): `const me = await getServerMe()`. `null` → `redirect("/sign-in?returnTo=" + encodeURIComponent("/library" + search))`.

## States

| State | Behaviour |
|---|---|
| Loading | 12 grid skeletons under the tabs. Tabs are interactive immediately. |
| Empty Saved | `EmptyState` **Your library is empty** / **Save books to find them here later.** / action **Browse books** → `/browse` |
| Empty In progress | **Nothing in progress** / **Books you start will appear here.** / **Browse books** |
| Empty Finished | **No finished books yet** / **Books you finish will appear here.** / no action |
| Error | `SectionError` **We couldn't load your library.** |
| Session ended while the page is open | `SignedInOnly` hides the page and asks the server page again, which redirects to `/sign-in?returnTo=/library` (with the tab). A 401 while the user is still signed in shows the Error state. |
| Remove failure | Toast with the API message, and the tile returns |
| Success | Grid |

## Done when

1. Vitest:
   - The tab from URL `?tab=finished` is selected.
   - Switching tabs updates the URL.
   - Saved "Remove" removes the tile optimistically and shows the toast with Undo, and Undo PUTs.
   - An unavailable item has no link, shows "No longer available", and Remove still works.
   - The in-progress play calls `playBook({ slug }, { chapterId, positionSec })`.
   - Each tab's empty copy.
   - Error copy.
2. Playwright:
   - Signed out, `/library` → `/sign-in?returnTo=%2Flibrary`.
   - The listener saves a book on P3 and sees it under Saved. Remove → gone. Undo → back.
   - After playing for 16s, In progress lists the book.
3. axe is clean. Tabs are keyboard operable (arrow keys move between tabs).

## Open questions

None.
