# A2 Admin Book Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create and edit books: details form, status card with permission-aware actions, cover upload to S3, archive, and permanent delete.

**Architecture:** The server pages fetch the `AdminBook` (404/403 → `notFound`) and hydrate `qk.admin.books.detail(id)`. Pure helpers (`bookAbilities`, `statusActions`, `toPatch`) hold the rules and are unit-tested. Cards are separate components. The upload helper is shared with A3.

**Tech Stack:** React Hook Form + zod (`createBookBody`, `updateBookBody` from `@audiobook/shared`), TanStack Query 5, `XMLHttpRequest` for upload progress, shadcn Dialog, RadioGroup and Popover.

**Spec:** `docs/superpowers/specs/frontend/admin/a2-book-editor.md`

## Global Constraints

- Every copy string, rule and permission comes from the spec tables. The status rules must match `apps/api/src/features/admin-books/server/route.ts:87-108`.
- Cover: types `image/jpeg`, `image/png`, `image/webp`. Max **5,242,880** bytes. Genres max **5**. Description max **5000**.
- Invalidation lists are exactly as in the spec's Data section.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Publish with 0 chapters:** the button is disabled with the hint, and if the API still says `NO_CHAPTERS` (a race with A3), the toast shows. → Task 2 test.
2. **Clearing optional fields** must send `null` (the API's PATCH clears on null). It must not send `""`, and must not omit the field. → Task 1 test `empty optional fields become null`.
3. **A presigned PUT that succeeds but the PATCH fails:** a retry must presign again (fresh key), never reuse the old key. → Task 3 test `retry presigns again`.
4. **Leaving with unsaved changes**, including during an upload, prompts. → Task 1 test (link guard) and Task 3 test (upload guard).
5. **The delete confirmation** must be an exact, case-sensitive match of the title, including spaces. → Task 4 test.

---

### Task 1: Rules helpers and details form

**Files:** Create `features/admin-books/abilities.ts`, `features/admin-books/to-patch.ts`, `features/admin-books/api/{use-admin-book,use-create-book,use-update-book}.ts`, `features/admin-books/components/{details-card,genre-picker,unsaved-guard}.tsx`, `app/(admin)/admin/books/new/page.tsx`, `app/(admin)/admin/books/[id]/page.tsx` (details card only for now), `features/admin-books/editor.test.tsx`.

**Interfaces:**
- Consumes: `AdminBook`, `Genre`, `qk`, `usePermissions`, `useMe`, `serverFetchApi`.
- Produces: `bookAbilities(p: Permissions, meId: string, book: Pick<AdminBook, "ownerId" | "status" | "chapters">): { canEdit: boolean; canArchive: boolean; canPublish: boolean; canDeletePermanently: boolean }`. `toPatch(dirty: Partial<Record<keyof FormValues, boolean>>, values: FormValues): UpdateBookBody`. `useAdminBook(id)`. `useCreateBook()`. `useUpdateBook(id)`. `<UnsavedGuard when={boolean} />`.

- [ ] **Step 1: Write the failing tests:**
  - `abilities`: own vs any (`book:update:own` + same owner → canEdit, other owner → not). Super admin → all. A publisher-only user → `canPublish` only. `canDeletePermanently` only for a super admin on ARCHIVED.
  - `empty optional fields become null`: dirty `narrator` with value "" → `{ narrator: null }`. Not-dirty fields are absent.
  - `create redirects`: POST → `replace("/admin/books/new-id")` and the toast "Book created. Add chapters next.".
  - `validation messages`: an empty title → "Enter a title.". Year 2101 → "Enter a year between 0 and 2100.".
  - `genre cap`: picking a 6th is disabled, with "You can pick up to 5 genres.".
  - `read-only for publisher`: inputs disabled and the note shown.
  - `save disabled until dirty`, then success toast "Changes saved.".
  - `link guard`: dirty, click "← Books" → the dialog "Leave without saving?".
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-books/editor`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin book details form`.

### Task 2: Status card

**Files:** Create `features/admin-books/status-actions.ts`, `features/admin-books/api/use-set-status.ts`, `features/admin-books/components/status-card.tsx`. Extend the tests.

**Interfaces:**
- Produces: `statusActions(book, abilities): { key: "publish" | "submit" | "toDraft" | "unpublish" | "restore"; label: string; target: BookStatus; disabledReason?: string }[]`, exactly per the spec table.

- [ ] **Step 1: Write the failing tests:**
  - A table-driven `statusActions` test over 4 statuses × 4 permission profiles (super admin, publisher-only, editor-only own, author on another's book), comparing against the spec table.
  - `publish disabled with no chapters`: `disabledReason` is "Add at least one chapter to publish.".
  - `NO_CHAPTERS from api`: toast "Add at least one chapter before publishing.".
  - `success toasts`, one per action.
  - `invalidates lists and home when published`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin book status card`.

### Task 3: Cover upload

**Files:** Create `features/uploads/upload-to-s3.ts`, `features/uploads/api/use-presign.ts`, `features/uploads/check-image.ts`, `features/admin-books/components/cover-card.tsx`, `features/uploads/uploads.test.ts`. Extend the editor tests.

**Interfaces:**
- Produces (A3 uses these too):
  - `presignUpload(body: PresignUploadBody): Promise<PresignResult>`
  - `uploadToS3(url: string, file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<void>` (XHR PUT, `Content-Type: file.type`, rejects on non-2xx or abort)
  - `checkCover(file: File): Promise<{ error?: string; warning?: string }>`

- [ ] **Step 1: Write the failing tests:**
  - `checkCover`: `image/gif` → "Use a JPEG, PNG or WebP image.". 6 MB → "This image is larger than 5 MB.". 600×400 → warning "This image is 600×400. Square covers look best.". 600×600 → `{}`.
  - `uploadToS3 progress`: a mock XHR emits progress 50 then load 200 → `onProgress(50)` and resolves. Status 403 → rejects.
  - `cover flow order`: presign → PUT → PATCH `{ coverKey: "covers/b1/x.png" }` → toast "Cover updated.".
  - `put failure message`: "The upload didn't finish. Try again.".
  - `retry presigns again`: PUT ok, PATCH 400 `INVALID_KEY` → message. Clicking again → a new presign call.
  - `remove cover`: PATCH `{ coverKey: null }`.
  - `upload guard`: during the upload, `beforeunload` is registered.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin cover upload`.

### Task 4: Danger zone and header

**Files:** Create `features/admin-books/components/{danger-zone,editor-header}.tsx`, `features/admin-books/api/use-delete-book.ts`. Extend the tests. Add the `e2e/fixtures/cover.png` fixture (600×600).

- [ ] **Step 1: Write the failing tests:**
  - `archive dialog`: confirm → POST `{ status: "ARCHIVED" }` and the toast "Book archived.".
  - `delete only for super admin on archived`.
  - `delete requires exact title`: "the silent signal" leaves the button disabled. "The Silent Signal" enables it. Confirm → DELETE, `replace("/admin/books")`, toast "Book deleted.".
  - `header meta`: "Added by Super Admin · Imported from LibriVox #4711". "View on site" only when published.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement and lay out the full edit page (8+4 desktop grid, phone order Status → Cover → Details → Chapters slot → Danger).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin book danger zone and layout`.

### Task 5: End-to-end

**Files:** Create `e2e/admin-book-editor.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2. The "add a chapter" step uses A3's UI if merged. Otherwise create the chapter through `page.request.post("/api/admin/books/{id}/chapters", { title: "Test chapter", durationSec: 60, externalAudioUrl: <the seed's SAMPLE_MP3> })` as the super admin. Add axe on both pages and the dialogs.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-book-editor`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin book editor e2e`.
