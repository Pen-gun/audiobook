# A3 Admin: chapter manager (section of `/admin/books/[id]`)

**Piece id:** A3 · **Needs:** A2 · **Mounts in:** A2's **Chapters** slot
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.1, §8.2, §8.9, §8.10, §10 (motion), §11
- [S2](../shared/s2-api-auth.md): `AdminBook` (`chapters[]`: `id`, `title`, `order`, `durationSec`, `audioKey`, `externalAudioUrl`), `qk.admin.books.detail`
- [A2](a2-book-editor.md): `presignUpload`, `uploadToS3`, `bookAbilities`, `UnsavedGuard`
- [S1](../shared/s1-foundation.md): `formatClock`, `formatDuration`
- API: `apps/api/src/features/admin-books/server/route.ts:119-165`, `chapters.service.ts`

## Purpose and audience

Add, reorder, rename, preview and delete a book's chapters. Visible to anyone who can open the editor. Changing chapters needs `canEdit` (`book:update:any`, or `:own` on their own book); everyone else sees a read-only list with preview.

## Wireframe (inside the Details column, full width on phone)

```
 ┌ Chapters ───────────────────────────────────────── 3 chapters · 1 h 12 min ┐
 │ ⠿  1  Static                         32:10   [▶ Preview]  ⋯                 │
 │ ⠿  2  The Relay                      21:04   [▶ Preview]  ⋯                 │
 │ ⠿  3  Signal Lost                    18:46   [▶ Preview]  ⋯                 │
 │                                                                             │
 │ [+ Add chapter]                                                             │
 └─────────────────────────────────────────────────────────────────────────────┘

 Add chapter (inline panel under the list, replaces the button while open)
 Title*        [                                   ]
 Audio         (●) Upload a file   ( ) Link to a file
               [Choose audio file]  MP3, M4A, AAC or OGG, up to 500 MB.
               chapter-04.mp3 · 41.2 MB · ▓▓▓▓▓▓░░░ Uploading… 62%   [Cancel]
 Length*       [ 45:00 ]   Filled in from the file. Use h:mm:ss or mm:ss.
               [Add chapter]  Cancel
```

Phone: the drag handle is replaced by **Move up** / **Move down** in the `⋯` menu (they are there on desktop too, as the keyboard path).

## Components and copy

**List**
- Header right: **{n} chapters · {formatDuration(sum)}** (`1 chapter` singular).
- Row: drag handle (`aria-hidden`; the button carries `aria-label="Reorder {title}"`), order (tabular, muted), title, `formatClock(durationSec)`, **Preview**, `⋯` (`aria-label="Options for {title}"`).
- `⋯` menu: **Rename**, **Move up** (hidden on first), **Move down** (hidden on last), **Delete chapter**.
- Rename: the title becomes an inline input (max 200), Enter or **Save** → `PATCH`, Esc or **Cancel** reverts. Empty → **Enter a title.**
- Reorder: drag (dnd-kit sortable, keyboard sensor: Space to lift, arrows, Space to drop) or Move up/down. Sends the full new id list `PUT …/chapters/order`. Optimistic; on error the order reverts and toast **We couldn't save the new order.** Live region announces **{title} moved to position {n}.**
- Delete → dialog **Delete "{title}"?** / **The audio file will be removed too. Anyone part-way through it will resume at the start of the next chapter. This can't be undone.** / **Delete chapter** (destructive) + **Cancel** → `DELETE`, toast **Chapter deleted.** API `LAST_CHAPTER` (409) → toast **A published book must keep at least one chapter. Unpublish it first.**
- Preview: not the S6 player (drafts can't be streamed through the listener endpoint). A small inline `<audio>` controller is used instead: **Preview** toggles to **Stop**; one preview plays at a time; source from `GET /api/admin/chapters/:id/stream` → `url`. Error `AUDIO_MISSING` → inline **No audio file for this chapter.**
- Read-only (`!canEdit`): no handles, no `⋯`, no Add button; Preview remains.

**Add chapter panel**
| Field | Copy and rules |
|---|---|
| Title | **Title**, required, ≤ 200 → **Enter a title.** Default: **Chapter {n+1}**. |
| Audio source | Radio **Upload a file** (default) / **Link to a file** |
| File | **Choose audio file**, `accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg"`. Helper **MP3, M4A, AAC or OGG, up to 500 MB.** Client checks: type → **Use an MP3, M4A, AAC or OGG file.**; > 524,288,000 bytes → **This file is larger than 500 MB.** Upload starts on pick (presign `kind: "audio"` → XHR PUT with progress **Uploading… {n}%**, **Cancel** aborts). Done → **Uploaded** with a check. |
| Link | **Audio URL**, must be `http(s)://` → **Enter a link that starts with http:// or https://.** |
| Length | **Length**, required, `h:mm:ss` or `mm:ss`, 1 s – 24 h → **Enter a length like 45:00 or 1:05:00.** Auto-filled from the file (or link) by loading it into a hidden `<audio preload="metadata">` and reading `duration` (rounded); helper **Filled in from the file. Use h:mm:ss or mm:ss.** If metadata can't be read: helper **We couldn't read the length. Enter it yourself.** The file and the link each keep their own length, and switching the source shows the other one. New audio clears the length of the audio before. **Try again**, or picking the same file after `INVALID_KEY`, keeps it. |
| Submit | **Add chapter** (disabled while uploading) → `POST …/chapters { title, durationSec, audioKey \| externalAudioUrl }` → appended, panel resets, toast **Chapter added.** |
| Errors | `INVALID_KEY` → **The upload didn't finish. Upload the file again.** · `AUDIO_KEY_IN_USE` → same message · others → `FormAlert` with the API message |
| Cancel | Closes the panel; an upload in progress is aborted (the orphan object is left; the API has no delete-upload endpoint). |

`UnsavedGuard` is active while an upload runs or the panel has a title/file.

## Data

| Endpoint | Body → result |
|---|---|
| `POST /api/admin/books/:id/chapters` | `{ title, durationSec (1–86400), audioKey? , externalAudioUrl? }` (exactly one) → `{ chapter }` 201 |
| `PUT /api/admin/books/:id/chapters/order` | `{ chapterIds }` (all of them) → `{ chapters }`. `ORDER_MISMATCH` 400 |
| `PATCH /api/admin/books/:id/chapters/:chapterId` | `{ title }` → `{ chapter }` |
| `DELETE /api/admin/books/:id/chapters/:chapterId` | 204. `LAST_CHAPTER` 409, `CHAPTER_NOT_FOUND` 404 |
| `POST /api/admin/uploads/presign` | `{ kind: "audio", bookId, contentType, sizeBytes }` |
| `GET /api/admin/chapters/:id/stream` | `{ url, expiresAt }` |

After every write: refetch `qk.admin.books.detail(id)` (it carries `totalDurationSec` and chapters) and invalidate `["admin","books"]`; if the book is published also `["books"]` and `qk.home`.

## States

| State | Behaviour |
|---|---|
| No chapters | `EmptyState` (compact) **No chapters yet** / **Add the first chapter to make this book playable.** / **Add chapter** |
| Pending reorder | Rows stay where dropped, `aria-busy` on the list |
| `ORDER_MISMATCH` (someone else changed chapters) | Revert, refetch, toast **The chapters changed in another tab. We've reloaded them.** |
| Upload error | Inline under the file with **Try again** (re-presigns) |

## Done when

1. Vitest: header count/sum; read-only mode hides handles/menu/add; rename PATCH + Esc revert; Move down sends the swapped full id list; reorder failure reverts with toast; `ORDER_MISMATCH` message; delete dialog + `LAST_CHAPTER` toast; preview fetches the admin stream URL and only one plays; length parser (`"45:00"`→2700, `"1:05:00"`→3900, `"0:00"`/`"25:00:00"`/`"abc"` invalid); auto-fill from mocked metadata; audio type/size checks; upload → POST with `audioKey`; link mode → POST with `externalAudioUrl`; cancel aborts the XHR.
2. Playwright (super admin): on a new draft add a chapter by link (the seed's sample MP3, length auto-filled), add a second, move it up, rename, preview plays, delete one. Keyboard reorder with Space/arrows.
3. axe clean, including the drag handles and the add panel.

## Open questions

1. A cancelled or abandoned upload leaves an orphan object in storage; the API has no endpoint to delete an unused upload. Acceptable for now (my call); a storage lifecycle rule or cleanup endpoint can come later.
