# A3 Admin Chapter Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Chapters section of the book editor: list, add (upload or link, length auto-filled), rename, reorder (drag and keyboard), preview and delete.

**Architecture:** `ChapterManager` receives the `AdminBook` and `canEdit` from A2. Pure helpers (`parseLength`, `moveId`) are unit-tested. Mutations refetch the book detail. Uploads reuse A2's `presignUpload`/`uploadToS3`. Reordering uses `@dnd-kit/sortable` with its keyboard sensor.

**Tech Stack:** `@dnd-kit/core` + `@dnd-kit/sortable`, TanStack Query 5, React Hook Form + zod, HTML `<audio>` for preview and metadata.

**Spec:** `docs/superpowers/specs/frontend/admin/a3-chapters.md`

## Global Constraints

- Audio types `audio/mpeg`, `audio/mp4`, `audio/x-m4a`, `audio/aac`, `audio/ogg`; max **524,288,000** bytes. Length **1–86400** s. Title ≤ **200**.
- Reorder always sends the complete id list.
- Copy exactly as in the spec. Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Two quick reorders** before the first PUT returns: the second must send an order based on the first, and a failure reverts to the last server order. → Task 2 test `rapid reorders`.
2. **Audio whose metadata reports `Infinity` or `NaN` duration** (some streams/VBR MP3s) → treat as unreadable, show the "enter it yourself" helper. → Task 3 test.
3. **Cancelling mid-upload, then submitting**: must not POST with a half-uploaded key. → Task 3 test `cancel clears key`.
4. **Deleting the chapter currently previewing** stops the preview. → Task 1 test.
5. **Rename to whitespace** → "Enter a title.", no request. → Task 1 test.

---

### Task 1: List, rename, delete, preview

**Files:** Create `features/admin-chapters/components/{chapter-manager,chapter-row,chapter-preview}.tsx`, `features/admin-chapters/api/{use-rename-chapter,use-delete-chapter,use-chapter-preview-url}.ts`, `features/admin-chapters/chapters.test.tsx`. Modify `app/(admin)/admin/books/[id]/page.tsx` (mount in the Chapters slot).

**Interfaces:**
- Consumes: `AdminBook`, `qk.admin.books.detail`, `bookAbilities` (A2), `formatClock`, `formatDuration` (S1).
- Produces: `<ChapterManager book={AdminBook} canEdit={boolean} />`. `usePreview()` store: `{ playingId: string | null; toggle(id): void; stop(): void }` (one preview at a time).

- [ ] **Step 1: Write the failing tests:** header "3 chapters · 1 h 12 min" and "1 chapter"; read-only hides "Reorder Static", "Options for Static" and "Add chapter" but keeps "Preview"; rename Enter → PATCH `{ title }`, Esc reverts, whitespace → "Enter a title." with no request; delete dialog → DELETE, toast "Chapter deleted."; `LAST_CHAPTER` toast copy; preview requests `/api/admin/chapters/c1/stream` and toggles to "Stop"; starting a second preview stops the first; deleting the previewing chapter stops it; `AUDIO_MISSING` → "No audio file for this chapter."; empty state copy.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-chapters`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin chapter list`.

### Task 2: Reorder

**Files:** Create `features/admin-chapters/move-id.ts`, `features/admin-chapters/api/use-reorder-chapters.ts`; modify `chapter-manager.tsx`, `chapter-row.tsx`. Install `@dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`.

**Interfaces:**
- Produces: `moveId(ids: string[], id: string, toIndex: number): string[]`.

- [ ] **Step 1: Write the failing tests:** `moveId` (move down, up, to ends, no-op); Move down on "Static" sends `{ chapterIds: ["c2","c1","c3"] }` and the live region reads "Static moved to position 2."; first row has no "Move up", last no "Move down"; failure reverts with toast "We couldn't save the new order."; `ORDER_MISMATCH` → refetch + "The chapters changed in another tab. We've reloaded them."; `rapid reorders`: two Move downs before the first resolves → second body built on the first; first fails → order equals last server order.
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement (serialize reorder mutations with `scope: { id: "reorder-" + bookId }`).
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin chapter reorder`.

### Task 3: Add chapter panel

**Files:** Create `features/admin-chapters/parse-length.ts`, `features/admin-chapters/read-duration.ts`, `features/uploads/check-audio.ts`, `features/admin-chapters/api/use-add-chapter.ts`, `features/admin-chapters/components/add-chapter-panel.tsx`. Extend tests.

**Interfaces:**
- Consumes: `presignUpload`, `uploadToS3` (A2), `UnsavedGuard` (A2), `FormAlert` (P5).
- Produces: `parseLength(s: string): number | null` (1–86400 else null); `formatLengthInput(sec: number): string` (`2700`→`"45:00"`, `3900`→`"1:05:00"`); `readDuration(src: string | File): Promise<number | null>` (null on error or non-finite); `checkAudio(file: File): string | undefined`.

- [ ] **Step 1: Write the failing tests:** `parseLength` cases from the spec; `formatLengthInput`; `readDuration` returns null for `Infinity`; `checkAudio` type and size messages; default title "Chapter 4"; upload flow: pick file → presign `{ kind: "audio", … }` → PUT progress "Uploading… 62%" → "Uploaded" → length filled "45:00" → submit POST `{ title, durationSec: 2700, audioKey }` → toast "Chapter added."; link mode POST has `externalAudioUrl` and no `audioKey`; invalid link message; `cancel clears key`: Cancel during upload aborts XHR and Add stays disabled until a new upload finishes; unreadable length helper copy; `INVALID_KEY` message.
- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin add chapter`.

### Task 4: End-to-end

**Files:** Create `e2e/admin-chapters.spec.ts`.

- [ ] **Step 1: Write the tests** from spec "Done when" 2 + axe. Create the draft book via API in `beforeAll`, delete it in `afterAll` (archive then DELETE as super admin).
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-chapters`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin chapters e2e`.
