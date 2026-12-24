# A1 Admin: books list (`/admin/books`)

**Piece id:** A1 · **Needs:** S7 · **Route:** `app/(admin)/admin/books/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.10 (Table), §8.11 (StatusBadge), §9
- [S2](../shared/s2-api-auth.md): `AdminBookListItem`, `qk.admin.books.list`, `usePermissions`, `<Can>`
- [S7](../shared/s7-admin-shell.md): `AdminPageHeader`, `requireSection("books")`
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §7, §9 (Books: table with search and status filter)

## Purpose and audience

This is where admins find any book to edit or review. It is a searchable table with a status filter.

| Audience | Scope (enforced by the API) |
|---|---|
| Super admin, or `book:update:any` / `book:publish` | Every book |
| `book:update:own` only (phase 3 authors) | Their own books (the API filters by `ownerId`) |
| `book:create` without any update right or `book:publish` | None: the API answers 403, so the list is not requested. The header stays, with **You can create books, but not open them** / **An editor will continue with each book you create.** in place of the search, filter and table. |

## Wireframes

**Desktop**
```
 Books                                              [Import from LibriVox]  [New book]
 Add, edit and publish books.
 ──────────────────────────────────────────────────────────────────────────────────
 [🔍 Search title or author            ]   Status: [All statuses ▾]
 ┌───────┬──────────────────────────────┬────────────┬──────────┬──────────┬──────────────┬───┐
 │ COVER │ TITLE                        │ STATUS     │ CHAPTERS │ LENGTH   │ UPDATED      │   │
 ├───────┼──────────────────────────────┼────────────┼──────────┼──────────┼──────────────┼───┤
 │ [▢]   │ The Silent Signal            │ ● Published│        3 │ 1 h 12 min│ 12 Dec 2026 │ ⋯ │
 │       │ Ada Author · LibriVox        │            │          │          │              │   │
 │ [▢]   │ Harbor Lights                │ ● Draft    │        2 │ 47 min   │ 10 Dec 2026  │ ⋯ │
 └───────┴──────────────────────────────┴────────────┴──────────┴──────────┴──────────────┴───┘
 [ Load more ]
```
Row height 56px. The cover is a 40px square (the typographic fallback at 40px shows only the first letter). The whole row is clickable and leads to the editor. The title cell's link is the accessible target.

**Phone (< md):** the table becomes a list.
```
 [▢] The Silent Signal                ›
     ● Published · 3 chapters · 1 h 12 min
```

## Components and copy

| Element | Copy and behaviour |
|---|---|
| Header | Title **Books**, description **Add, edit and publish books.** |
| Header actions | **Import from LibriVox** (secondary) → `/admin/imports`, shown with `<Can perm="book:import">`. **New book** (primary) → `/admin/books/new`, shown with `<Can perm="book:create">`. |
| Search | Label (sr-only) **Search books**, placeholder **Search title or author**. Debounced 300ms. nuqs `q`. |
| Status filter | Select labelled **Status**: **All statuses**, **Draft**, **Pending**, **Published**, **Archived**. nuqs `status`. |
| Columns | **COVER** (sr-only header text "Cover") · **TITLE** (title + `authorName`, plus ` · LibriVox` when `source === "LIBRIVOX"`) · **STATUS** (`StatusBadge`) · **CHAPTERS** (`chapterCount`, right-aligned) · **LENGTH** (`formatDuration(totalDurationSec)`) · **UPDATED** (`updatedAt`, `d MMM yyyy`) · actions |
| Row menu `⋯` (`aria-label="Actions for {title}"`) | **Edit** → `/admin/books/{id}`. **View on site** → `/books/{slug}`, opens in a new tab, shown only when `status === "PUBLISHED"`. |
| Load more | **Load more** while `nextCursor` is set |

Status changes, archive and delete happen in the editor (A2), not in the table, so there is one place where those rules are explained.

## Data

| Endpoint | Query → fields |
|---|---|
| `GET /api/admin/books` | `q?`, `status?` (`DRAFT\|PENDING\|PUBLISHED\|ARCHIVED`), `cursor?`, `limit=24` → `Paginated<AdminBookListItem>`: `id`, `slug`, `title`, `authorName`, `coverUrl`, `status`, `source`, `chapterCount`, `totalDurationSec`, `updatedAt` |

The hook is `useAdminBooks(params)`, an infinite query keyed by `qk.admin.books.list(params)`.

## States

| State | Behaviour |
|---|---|
| Loading | 8 skeleton rows (56px) under the real header row |
| Empty, no filters | `EmptyState` **No books yet** / **Add your first book or import one from LibriVox.** / actions: the same two buttons as the header (permission-gated) |
| Empty, with filters | **No books match** / **Try a different search or status.** / **Clear filters** |
| Error | `SectionError` **We couldn't load books.** |
| Refetching | Previous rows stay, with `aria-busy` |

## Done when

1. Vitest:
   - Columns and values render from a fixture.
   - The LibriVox suffix shows.
   - "View on site" appears only for Published.
   - Search debounce sets `q`.
   - Status select sets `status=DRAFT`, and the API receives it.
   - Header buttons are gated (`book:create`, `book:import`).
   - Empty and filtered-empty copy, and the error copy.
   - Load more uses the cursor.
2. Playwright: the super admin sees the seeded demo books. Filtering Published lists them. Clicking a row opens `/admin/books/{id}`. The moderator sees the list but no "New book" button.
3. axe is clean, and the table has a caption (sr-only) **Books**. At 390px the list layout shows.

## Open questions

None.
