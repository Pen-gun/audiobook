# A2 Admin: book editor (`/admin/books/new`, `/admin/books/[id]`)

**Piece id:** A2 · **Needs:** A1 · **Routes:** `app/(admin)/admin/books/new/page.tsx`, `app/(admin)/admin/books/[id]/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.1, §8.2, §8.9 (Dialog), §8.11, §9
- [S2](../shared/s2-api-auth.md): `AdminBook`, `PresignResult`, `Genre`, `qk.admin.books.*`, `qk.genres`, `usePermissions`, `useMe`
- [S7](../shared/s7-admin-shell.md): `AdminPageHeader`, `requireSection("books")`
- [A3](a3-chapters.md): fills the **Chapters** slot on the edit page
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §7 (permissions, own vs any), §9 (book form, status, archive, permanent delete), §14 ("Delete" = archive)
- [Research](../2026-12-24-competitor-research.md): P15 (square covers)

## Purpose and audience

Create a book, then edit its details and cover, move it through its statuses, archive it, or (super admin only) delete it permanently.

| Audience | Can |
|---|---|
| `book:create` | Use `/admin/books/new`. Without an update right or `book:publish` they cannot open the book afterwards, so they stay on the page: the note reads **You can create books, but not open them. An editor will add the cover and chapters.**, the form empties and the toast says **Book created. An editor will continue with it.** |
| `book:update:any`, or `:own` on their own book | Edit details and cover, change Draft ↔ Pending, unpublish, restore from Archived |
| `book:publish` | Publish and unpublish. Without update rights the details are **read-only**. |
| `book:delete:any`, or `:own` on their own book | Archive |
| Super admin | Everything, including **Delete permanently** (archived books only) |

**Client helpers** (they mirror `apps/api/src/features/admin-books/server/route.ts`):
- `canEdit = isSuperAdmin || can("book:update:any") || (can("book:update:own") && book.ownerId === me.id)`
- `canArchive` is the same shape with `book:delete:*`.
- `canPublish = can("book:publish")`

## Wireframes

**Edit page, desktop (≥ lg): an 8 + 4 column split inside the admin content area**
```
 ← Books
 The Silent Signal                                    [View on site ↗] (if published)
 Added by Super Admin · Imported from LibriVox #4711   (small, muted)
 ─────────────────────────────────────────────────────────────────────────────
 ┌ Details ────────────────────────────────┐   ┌ Status ───────────────────────┐
 │ Title*            [                   ] │   │ ● Draft                       │
 │ Author*           [                   ] │   │ Only admins can see this book.│
 │ Narrator          [                   ] │   │ [Publish]                     │
 │ Description       [                   ] │   │ Add at least one chapter to   │
 │                   [                   ] │   │ publish. (when 0 chapters)    │
 │                   0 / 5000              │   └───────────────────────────────┘
 │ Language [English ▾]  Year [ 1844 ]     │   ┌ Cover ────────────────────────┐
 │ Genres  (Fiction ✕)(History ✕) [+ Add]  │   │ ┌──────────┐                  │
 │ Access  (●) Free  ( ) Premium           │   │ │  160px   │                  │
 │                                         │   │ └──────────┘                  │
 │                       [Save changes]    │   │ [Upload cover] Remove         │
 └─────────────────────────────────────────┘   │ JPEG, PNG or WebP, up to 5 MB.│
 ┌ Chapters (A3) ──────────────────────────┐   │ Square images look best.      │
 │ …                                       │   └───────────────────────────────┘
 └─────────────────────────────────────────┘   ┌ Danger zone ──────────────────┐
                                               │ [Archive book]                │
                                               │ [Delete permanently] (SA,     │
                                               │   archived only)              │
                                               └───────────────────────────────┘
```
Cards here are allowed. The admin uses bordered `--card` panels (`--radius-lg`, 24px padding, `h3` titles). The no-card rule covers book tiles, not admin forms.

**New page:** only the Details card, full width (max 720px), with the note **You can add a cover and chapters after you create the book.** and the submit **Create book**.

**Phone:** one column in the order Status → Cover → Details → Chapters → Danger zone.

## Components and copy

**Details form** (React Hook Form + `createBookBody` or `updateBookBody` from `@audiobook/shared`)

| Field | Label | Rules → message |
|---|---|---|
| `title` | **Title** | required, ≤ 200 → **Enter a title.** / **Use 200 characters or fewer.** |
| `authorName` | **Author** | required, ≤ 200 → **Enter the author.** |
| `narrator` | **Narrator** (optional) | ≤ 200. Empty → sent as `null`. |
| `description` | **Description** (optional) | ≤ 5000, counter **{n} / 5000**. Empty → `null`. Plain text. |
| `language` | **Language** | Select from `lib/languages.ts`. Default `en`. A current value outside the list shows as **{code}** and is kept. |
| `publishedYear` | **Year first published** (optional) | integer 0–2100 → **Enter a year between 0 and 2100.** Empty → `null`. |
| `genreIds` | **Genres** | ≤ 5. Multi-select popover over `GET /api/genres?all=1`. At 5: **You can pick up to 5 genres.** Chips use the selected style. If the user has `genre:manage`, the popover footer has **Manage genres** → `/admin/genres` (new tab). |
| `accessLevel` | **Access** | Radio: **Free** / **Premium**. Helper for Premium: **Premium books can't be streamed until subscriptions launch.** |

- Submit (edit): **Save changes**. It checks and sends only dirty fields via `PATCH`, and is disabled until something changes. Success toast: **Changes saved.**
- Submit (new): **Create book** → `POST` → `router.replace("/admin/books/{id}")`, toast **Book created. Add chapters next.**
- Unsaved changes: `beforeunload` prompt while dirty, plus an in-app link guard dialog **Leave without saving?** / **Your changes to this book will be lost.** / **Leave** + **Stay**.
- Read-only mode (`!canEdit`): all fields disabled, and a note at the top of the card: **You can review and publish this book, but not edit it.**

**Status card**

| Status | Explanation line | Actions (each shown only if allowed) |
|---|---|---|
| Draft | **Only admins can see this book.** | **Publish** (`canPublish`; disabled with hint **Add at least one chapter to publish.** when there are 0 chapters) · **Submit for review** (→ PENDING; `canEdit && !canPublish`) |
| Pending | **Waiting for a publisher to review it.** | **Publish** (`canPublish`) · **Back to draft** (`canEdit`) |
| Published | **Listeners can find and play this book.** | **Unpublish** (→ DRAFT; `canPublish \|\| canEdit`) |
| Archived | **Hidden from listeners. Their progress and library entries stay but show as unavailable.** | **Restore to draft** (`canEdit`) |

Publish and unpublish happen immediately, followed by a toast: **Book published.** / **Book unpublished.** / **Submitted for review.** / **Moved back to draft.** / **Book restored to draft.** An API `NO_CHAPTERS` error → toast **Add at least one chapter before publishing.**

**Cover card** (edit page only; `canEdit` to change)
- Preview 160px square (typographic fallback when there's no cover).
- **Upload cover**: a file input, `accept="image/jpeg,image/png,image/webp"`.
- **Remove** (link-button) → `PATCH { coverKey: null }`.
- Helper: **JPEG, PNG or WebP, up to 5 MB. Square images look best.**
- Client checks before upload:
  - Type → **Use a JPEG, PNG or WebP image.**
  - Size > 5,242,880 bytes → **This image is larger than 5 MB.**
  - Not square (read with `createImageBitmap`) → a non-blocking warning under the preview: **This image is {w}×{h}. Square covers look best.**
- Upload flow:
  1. `POST /api/admin/uploads/presign { kind: "cover", bookId, contentType, sizeBytes }` → `{ key, uploadUrl }`.
  2. `PUT uploadUrl`, body = file, header `Content-Type`. Use `XMLHttpRequest` for progress, shown as a bar **Uploading… {n}%**.
  3. `PATCH /api/admin/books/:id { coverKey: key }`.
  4. Toast **Cover updated.**
- Failures:
  - The PUT fails → **The upload didn't finish. Try again.**
  - API `UNSUPPORTED_TYPE` or `FILE_TOO_LARGE` → their messages, as returned.
  - `INVALID_KEY` → **The upload didn't finish. Try again.**

**Danger zone**
- **Archive book** (`canArchive`, status not Archived) → Dialog:
  - **Archive this book?**
  - **It will be hidden from listeners. You can restore it later.**
  - **Archive book** (destructive) / **Cancel**
  - → `POST status ARCHIVED`, toast **Book archived.**
- **Delete permanently** (super admin, status Archived) → Dialog:
  - **Delete "{title}" permanently?**
  - **This removes the book, its chapters and uploaded files. This can't be undone.**
  - Input labelled **Type {title} to confirm** (the shared confirm dialog; the title keeps all its spaces). The button **Delete permanently** (destructive) is enabled only on an exact match.
  - → `DELETE`, then `router.replace("/admin/books")` and toast **Book deleted.** `BOOK_NOT_FOUND` counts as deleted.

**A status that changed elsewhere:** right before a status change, an archive or a permanent delete, the page fetches the book. If its status is not the one shown, nothing is sent, the page shows the fresh book and the toast says **This book's status changed. Check it and try again.** A change in the moment between that answer and the write is not caught, because the API has no conditional write.

**Header**
- Back link **← Books** → `/admin/books`.
- Title = book title (new page: **New book**).
- Meta line:
  - **Added by {owner.name}**
  - plus ` · Imported from LibriVox #{sourceExternalId}` when `source === "LIBRIVOX"`
- **View on site** (secondary, opens in a new tab) when Published.

## Data

| Endpoint | Body / fields |
|---|---|
| `GET /api/admin/books/:id` | `{ book: AdminBook }`. 404 → `notFound()`. 403 → `notFound()`. |
| `POST /api/admin/books` | `createBookBody` → `{ book }` (201) |
| `PATCH /api/admin/books/:id` | `updateBookBody` (any subset + `coverKey`) → `{ book }`. Errors `INVALID_GENRE`, `INVALID_KEY`, 403. |
| `POST /api/admin/books/:id/status` | `{ status }` → `{ book }`. Errors `NO_CHAPTERS` (400), 403. |
| `DELETE /api/admin/books/:id` | super admin, 204. `NOT_ARCHIVED` (409). |
| `POST /api/admin/uploads/presign` | `{ kind: "cover", bookId, contentType, sizeBytes }` → `PresignResult`. Errors `UNSUPPORTED_TYPE`, `FILE_TOO_LARGE`. |
| `GET /api/genres?all=1` | `genres: Genre[]` |

After each mutation, set `qk.admin.books.detail(id)` from the response and invalidate `["admin","books"]` (all list params). After status, cover or detail changes to a published book, also invalidate `qk.home` and `["books"]`.

## States

| State | Behaviour |
|---|---|
| Loading (edit) | Server-fetched with `serverFetchApi`, so no loading state on first view |
| Not found / forbidden | 404 page |
| Save pending | **Save changes** shows `loading` and the form is read-only |
| Field errors | Under the fields. Server errors without a field show in a `FormAlert` at the top of the card. |
| Genres error | The popover shows **Couldn't load genres** with **Try again** |
| Upload in progress | Bar plus percentage. **Upload cover** disabled. Navigation guard active. |

## Done when

1. Vitest:
   - The status-card matrix (each status × permission set shows exactly the spec's actions).
   - `canEdit` for own vs any.
   - Read-only mode for a publisher-only user.
   - Dirty-only PATCH body.
   - Empty optional fields sent as `null`.
   - The genre cap at 5.
   - New-book create → `replace("/admin/books/{id}")`.
   - Cover checks: type, size and the square warning.
   - Upload flow call order: presign → PUT → PATCH, with progress shown.
   - PUT failure message.
   - Archive dialog → `POST { status: "ARCHIVED" }`.
   - The delete button is enabled only on an exact title match and is shown only to the super admin on Archived books.
   - `NO_CHAPTERS` toast.
2. Playwright (super admin):
   - Create a book.
   - Upload a 600×600 PNG fixture cover (`e2e/fixtures/cover.png`) → the preview shows.
   - Add a chapter (A3).
   - Publish → it appears on `/browse?q={title}`.
   - Unpublish.
   - Archive → Delete permanently → gone from the list.
   - The moderator opens a book → read-only details plus a Publish button.
3. axe is clean on the new and edit pages and with the dialogs open.

## Open questions

None.
