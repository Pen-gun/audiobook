# A7 Admin: genres (`/admin/genres`)

**Piece id:** A7 · **Needs:** A3, P2 · **Route:** `app/(admin)/admin/genres/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.2, §8.9, §8.10
- [S2](../shared/s2-api-auth.md): `Genre` (`id`, `name`, `slug`, `bookCount`), `qk.genres`
- [S7](../shared/s7-admin-shell.md): `requireSection("genres")`
- API: `apps/api/src/features/genres/server/route.ts`. The name is 1–60 characters and the slug comes from the name. Renaming changes the slug. `bookCount` counts **published** books only. Deleting removes the genre from every book.

## Purpose and audience

Add, rename and delete the genres used for browsing. Needs `genre:manage`.

## Wireframe

```
 Genres
 Genres group books on the home page and in Browse.
 [ New genre name                 ] [Add genre]
 ┌──────────────────────────┬───────────────────────┬────────────────────┬────┐
 │ NAME                     │ LINK                  │ PUBLISHED BOOKS    │    │
 │ Fiction                  │ /browse?genre=fiction │                 12 │ ⋯  │
 │ Science Fiction          │ /browse?genre=science…│                  3 │ ⋯  │
 │ Poetry                   │ /browse?genre=poetry  │                  0 │ ⋯  │
 └──────────────────────────┴───────────────────────┴────────────────────┴────┘
```
There's no pagination: the API returns every genre. Phone: a list showing the name and count, with `⋯`.

## Components and copy

| Element | Copy and behaviour |
|---|---|
| Header | **Genres** / **Genres group books on the home page and in Browse.** |
| Add | Input label (sr-only) **New genre name**, placeholder **New genre name**, 1–60 characters → **Enter a name.** / **Use 60 characters or fewer.** **Add genre** → `POST { name }` → row added in name order, input cleared, toast **Genre added.** |
| Columns | **NAME** · **LINK** (`/browse?genre={slug}` in mono `caption`; a link that opens in a new tab) · **PUBLISHED BOOKS** (`bookCount`, right-aligned) |
| Row menu `⋯` (`aria-label="Options for {name}"`) | **Rename**, **Delete genre** |
| Rename | Inline input as in A3 (Enter saves, Esc cancels) → `PATCH { name }` → toast **Genre renamed.** If `bookCount > 0`, a helper under the input while editing: **Renaming changes the Browse link. Old links to this genre will stop working.** |
| Delete | Dialog **Delete {name}?** / body: `bookCount > 0` → **It will be removed from {bookCount} published books (and any drafts). The books stay.** / 0 → **No published books use it.** / **Delete genre** (destructive) + **Cancel** → toast **Genre deleted.** |
| Errors | `GENRE_EXISTS` (409) → under the field **A genre with this name already exists.** · 400 "Invalid genre name" (the name has no letters or digits) → **Use at least one letter or number.** · `GENRE_NOT_FOUND` → toast **This genre was deleted elsewhere.** and refetch |

After writes: invalidate `qk.genres` (both `all` variants), `qk.home` and `["books"]`.

## Data

| Endpoint | Fields |
|---|---|
| `GET /api/genres?all=1` | `genres: Genre[]`, sorted by name |
| `POST /api/genres` | `{ name }` → `{ genre }` 201 |
| `PATCH /api/genres/:id` | `{ name }` → `{ genre }` |
| `DELETE /api/genres/:id` | 204 |

## States

| State | Behaviour |
|---|---|
| Loading | 6 skeleton rows |
| Empty | **No genres yet** / **Add one above to start grouping books.** |
| Error | `SectionError` **We couldn't load genres.** |

## Done when

1. Vitest:
   - Add sends POST and inserts the row in name order, and the toast.
   - `GENRE_EXISTS` field error. The 400 "Use at least one letter or number.".
   - Rename shows the link warning only when `bookCount > 0`, then PATCH.
   - The delete dialog body for both counts, then DELETE and the toast.
   - Empty and error copy. Invalidations.
2. Playwright (super admin): add "Test Genre", rename it to "Test Genre 2", delete it. Adding "Fiction" shows the "already exists" error.
3. axe is clean.

## Open questions

None. (Renaming breaking old Browse links is API behaviour. The UI warns about it.)
