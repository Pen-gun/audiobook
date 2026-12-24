# A4 Admin: LibriVox imports (`/admin/imports`)

**Piece id:** A4 · **Needs:** S7 · **Route:** `app/(admin)/admin/imports/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.10, §8.11, §9
- [S2](../shared/s2-api-auth.md): `LibrivoxSearchResult`, `ImportJob`, `qk.admin.imports.*`
- [S7](../shared/s7-admin-shell.md): `AdminPageHeader`, `requireSection("imports")`
- API: `apps/api/src/features/imports/` (route, service, queue). Jobs run one at a time in the API process. A finished import creates a **Draft** book.

## Purpose and audience

Search LibriVox's public-domain catalogue, start an import, and follow its progress. Needs `book:import` (super admin by default).

## Wireframe

```
 Import from LibriVox
 Public-domain audiobooks. Imported books arrive as drafts for you to check and publish.
 ─────────────────────────────────────────────────────────────────────────────
 [🔍 Search LibriVox by title or author        ] [Search]
 ┌──────────────────────────────────────────────┬─────────┬──────────┬──────────┬──────────────┐
 │ TITLE                                        │ LANGUAGE│ LENGTH   │ SECTIONS │              │
 │ The Count of Monte Cristo                    │ English │ 47 h 2 min│     117 │ [Import]     │
 │ Alexandre Dumas                              │         │          │          │              │
 │ Moby-Dick                                    │ English │ 24 h 5 min│     136 │ Imported     │
 └──────────────────────────────────────────────┴─────────┴──────────┴──────────┴──────────────┘
 ☐ Copy audio to our storage  (applies to the next import)

 Recent imports                                                     (h2)
 ┌───────────────────┬─────────────┬─────────────────┬──────────────────────────┐
 │ BOOK              │ STATUS      │ STARTED         │                          │
 │ #4711             │ ● Running   │ 24 Dec 2026     │                          │
 │ #1023             │ ● Done      │ 23 Dec 2026     │ Open book →              │
 │ #88               │ ● Failed    │ 23 Dec 2026     │ Error: …                 │
 └───────────────────┴─────────────┴─────────────────┴──────────────────────────┘
 [Load more]
```
Phone: both tables become stacked lists. The Import button is full width under each result.

## Components and copy

| Element | Copy and behaviour |
|---|---|
| Header | **Import from LibriVox** / **Public-domain audiobooks. Imported books arrive as drafts for you to check and publish.** |
| Search | Label (sr-only) **Search LibriVox**, placeholder **Search LibriVox by title or author**, button **Search**. Submit on Enter or the button. No debounce, because it calls an external service. 1–200 characters after trimming. Empty → nothing happens. nuqs `q`, so results survive reloads. |
| Result row | Title, `authors` (muted), language (`languageName`), `formatDuration(totalTimeSecs)`, `sectionCount`. Action: **Import** (secondary sm), or **Imported** (muted text, `alreadyImported`), or **Starting…** while the POST is pending, or **Queued** after a 201 or while a job for it is queued or running. A finished job does not count: the search result says whether the book exists, and is updated when a job finishes. It is one button in every state (`aria-disabled`, changing label), and one live region tells the change. |
| Copy toggle | Checkbox **Copy audio to our storage**. Helper (small, muted): **Off: chapters stream from LibriVox's servers. On: we download every file first, which is slower and uses storage.** Default off. |
| Import | `POST { externalId, copyToStorage }`. 201 → toast **Import started.** and the job is prepended to Recent imports. 409 `ALREADY_IMPORTED` → the row switches to **Imported** with toast **This book is already imported or being imported.** |
| Recent imports | Columns: **BOOK** (`title` when the API has it, which is from the moment the job starts running; else the title remembered from this session's search; else just the id. The id `#{externalId}` always shows under it in muted text. Plain text, since LibriVox page URLs can't be built from the id) · **STATUS** (`StatusBadge` mapping: QUEUED **Queued** neutral, RUNNING **Running** accent + spinner, DONE **Done** success, FAILED **Failed** destructive) · **STARTED** (`createdAt`, `d MMM yyyy, HH:mm`) · details: DONE → **Open book →** `/admin/books/{bookId}`, for people who can open the Books section. FAILED → `error` text in `small` destructive, clamped to 2 lines and expandable with **Show error**. |
| Polling | While any listed job is QUEUED or RUNNING, refetch every loaded page each **5 s** (`refetchInterval`). Jobs run oldest first, so the running one can be on a later page. Not in a hidden tab. Stop when none are. When a job turns DONE, toast **Import finished. The book is ready as a draft.** with action **Open** → editor. |

## Data

| Endpoint | Query/body → fields |
|---|---|
| `GET /api/admin/imports/search?q=` | `results: LibrivoxSearchResult[]`: `externalId`, `title`, `authors`, `language`, `totalTimeSecs`, `sectionCount`, `alreadyImported`. 502 `LIBRIVOX_UNAVAILABLE`. 400 on empty or too long. |
| `POST /api/admin/imports` | `{ externalId, copyToStorage }` → `{ job: ImportJob }` 201. 409 `ALREADY_IMPORTED`. |
| `GET /api/admin/imports?cursor&limit=20` | `Paginated<ImportJob>`: `id`, `source`, `externalId`, `status`, `copyToStorage`, `error`, `bookId`, `createdAt`, `updatedAt` |

After a job turns DONE: invalidate `["admin","books"]`.

## States

| Section | Loading | Empty | Error |
|---|---|---|---|
| Search (before searching) | — | Muted line **Search for a title or author to see what's available.** | — |
| Search results | 5 skeleton rows, the button shows `loading` | **Nothing on LibriVox matches "{q}".** | 502 → `SectionError` **LibriVox isn't responding. Try again in a minute.** with **Try again**. Others → **We couldn't search LibriVox.** |
| Recent imports | 3 skeleton rows | **No imports yet.** | **We couldn't load imports.** |

## Done when

1. Vitest:
   - An empty search sends no request.
   - Search sends `q` trimmed.
   - The result row states Import / Imported / Starting… / Queued.
   - The copy toggle value is sent in the POST.
   - 409 → "Imported" and the toast.
   - The 502 message.
   - The status badge mapping.
   - Polling turns on when a RUNNING job is present (fake timers: a second fetch at 5 s) and off when all are DONE.
   - The DONE transition toasts with Open.
   - FAILED shows the error with Show error.
   - Open book links to the editor.
2. Playwright (super admin): search against the real API. This needs LibriVox to be reachable, so the test is tagged `@network` and skipped in CI when `E2E_OFFLINE=1`. Search "dumas" → results. A route-mocked variant (Playwright `page.route` on `/api/admin/imports/search`) covers the 502 message offline. The moderator gets a 404 at `/admin/imports`.
3. axe is clean.

## Open questions

None. (Decision 6 in the index: S0 Task 3 adds `ImportJob.title`, filled when the worker fetches the book. Queued jobs fall back to the remembered title or the id.)
