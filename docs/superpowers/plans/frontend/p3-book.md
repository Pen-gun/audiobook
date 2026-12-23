# P3 Book Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/books/[slug]`: a server-rendered hero and metadata, a primary listen action with every state, the library toggle, description, chapters, bookmarks and reviews (including moderation).

**Architecture:** The server `page.tsx` fetches `BookDetail` (404 → `notFound()`), sets metadata and hydrates `qk.books.detail(slug)`. The client `BookView` composes section components. Each section owns its own query and mutation hooks under `features/{progress,library,bookmarks,reviews}/api`, so the sections fail independently.

**Tech Stack:** Next.js 16, TanStack Query 5 (optimistic updates), shadcn Dialog, DropdownMenu, RadioGroup and Textarea, S6 player hooks.

**Spec:** `docs/superpowers/specs/frontend/pages/p3-book.md`

## Global Constraints

- Every copy string and state comes from the spec tables, including the primary action states.
- Reviews page size is **10**. Chapter list shows **20** before "Show all". Description clamps at **6** lines. Note max **500**. Review body max **2000**.
- The invalidation lists are exactly as in the spec's Data section.
- Mutations that show inline errors pass `meta: { toast: false }`.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Progress points at a chapter that was deleted** (`chapterId` not in `chapters`): the label must fall back to **Start listening**, not "Ch. undefined". → Task 2 test `stale chapter id falls back`.
2. **A description with HTML or script text:** render it as text only, never `dangerouslySetInnerHTML`. → Task 3 test `description renders as text`.
3. **Double-clicking Post review** sends one PUT. The rate limit is 10 per 60s per user. → Task 5 test `post once`.
4. **Bookmark rows for a chapter that no longer exists:** show **Ch. — · 12:04** and keep Delete working. → Task 4 test.
5. **A book archived while the page is open:** the library PUT returns 404 `BOOK_NOT_FOUND` → revert, toast "Book not found". → Task 2 test `library 404 reverts`.

---

### Task 1: Server page, metadata, hero shell

**Files:** Create `app/(main)/books/[slug]/page.tsx`, `features/books/api/use-book.ts`, `features/books/components/{book-view,book-hero,genre-line}.tsx`, `features/books/book.test.tsx`.

**Interfaces:**
- Consumes: `serverFetchApi` (S2), `qk.books.detail`, `BookDetail`, `ApiError` (S2). `MetadataStrip`, `Rating` (S1). `lib/languages.ts` (P2; if P2 isn't merged yet, create it with the list from P2's plan).
- Produces: `useBook(slug): UseQueryResult<BookDetail>`. `languageName(code: string): string`.

- [ ] **Step 1: Write the failing tests:**
  - `metadata`: `generateMetadata({ params: { slug } })` → title "The Silent Signal by Ada Author · Earmark", and `openGraph.images[0]` is the cover URL.
  - `404`: `serverFetchApi` throws `ApiError(…, 404, "BOOK_NOT_FOUND")` → `notFound` is called.
  - `hero renders`: the h1 title, "by" + author, "Narrated by …", genre links `/browse?genre=science-fiction`, strip labels NARRATOR, LENGTH, LANGUAGE, RELEASED, CHAPTERS.
  - `omits null narrator and year`.
  - `languageName("en") === "English"`, `languageName("xx") === "XX"`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/books`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): book page hero`.

### Task 2: Primary action and library toggle

**Files:** Create `features/progress/api/use-book-progress.ts`, `features/library/api/{use-saved,use-toggle-saved}.ts`, `features/books/components/{primary-action,library-toggle}.tsx`, `features/books/primary-action.ts` (pure state function). Extend `book.test.tsx`.

**Interfaces:**
- Consumes: `usePlayBook`, `usePlayer` (S6). `useRequireListener` (S3). `useMe` (S2).
- Produces: `primaryActionState(input: { book: BookDetail; progress: ProgressRow | null; player: { bookId: string | null; status: PlayerStatus } }): { kind: "start" | "resume" | "again" | "pause" | "continue" | "premium" | "noAudio"; label: string }`. `useBookProgress(bookId, enabled)`. `useSaved(bookId, enabled)`. `useToggleSaved(bookId)`.

- [ ] **Step 1: Write the failing tests:**
  - A table-driven `primaryActionState` test, one case per spec row: "Start listening", "Resume · Ch. 2, 5:00", "Listen again", "Pause", "Resume", "Not available yet", "No audio yet".
  - `stale chapter id falls back`: a progress `chapterId` not in the book → "Start listening".
  - `signed out save opens gate`: the dialog heading "Sign up to keep a library".
  - `optimistic toggle`: click → `aria-pressed="true"` before the response.
  - `library 404 reverts`: PUT → 404 `BOOK_NOT_FOUND` → `aria-pressed="false"` and a toast.
  - `premium caption`: "This book isn't available to stream yet.".
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. The `useSaved` and `useBookProgress` queries are enabled only when `useMe().data` is non-null.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): book primary action and library toggle`.

### Task 3: About and chapters

**Files:** Create `features/books/components/{about-book,chapter-list}.tsx`. Extend the tests.

**Interfaces:**
- Consumes: `formatClock` (S1), `usePlayBook`, `usePlayer`.

- [ ] **Step 1: Write the failing tests:**
  - `description renders as text`: a description `"<img src=x onerror=alert(1)>"` appears as literal text, and there is no `img` element.
  - `clamp toggle`: a long description shows "Show more" with `aria-expanded="false"`. Clicking it shows "Show less".
  - `chapter rows`: the button "Play chapter 1: Static" calls `playBook(book, { chapterId: "c1", positionSec: 0 })`. A duration of 0 shows "—".
  - `current chapter`: progress on c2 → that row has `aria-current="true"` and "Last played". With the player playing c2 → "Now".
  - `show all`: 117 chapters → 20 rows, plus a button "Show all 117 chapters" that reveals 117.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): book description and chapters`.

### Task 4: Bookmarks section

**Files:** Create `features/bookmarks/api/{use-bookmarks,use-update-bookmark,use-delete-bookmark}.ts`, `features/bookmarks/components/bookmark-list.tsx`. Extend the tests.

**Interfaces:**
- Produces: `useBookmarks(bookId, enabled)`. `useUpdateBookmark(bookId)` → `mutate({ id, note })`. `useDeleteBookmark(bookId)` → `mutate(id)`.

- [ ] **Step 1: Write the failing tests:**
  - `hidden when signed out`.
  - `lists bookmarks`: "Ch. 1 · 12:04" and the note text.
  - `missing chapter label`: a bookmark whose chapter isn't in the book → "Ch. — · 12:04".
  - `play from bookmark`: calls `playBook(book, { chapterId, positionSec: 724 })`.
  - `edit note`: Edit note → type → Save → PATCH body `{ note: "…" }`. Over 500 characters is blocked.
  - `delete`: DELETE is called and the toast reads "Bookmark deleted.".
  - `empty`: shows the empty sentence.
  - `error`: "We couldn't load your bookmarks.".
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): book bookmarks section`.

### Task 5: Reviews

**Files:** Create `features/reviews/api/{use-reviews,use-my-review,use-upsert-review,use-delete-own-review,use-remove-review}.ts`, `features/reviews/components/{reviews-section,rating-summary,review-form,star-input,review-item}.tsx`. Extend the tests.

**Interfaces:**
- Consumes: `Can` (S2), `useRequireListener` (S3), `ReviewDto`.
- Produces: `formatDate(iso: string): string` in `lib/format.ts` (`"2026-03-12T…"` → `"12 Mar 2026"`, `Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })`). A1, A4 and A5 reuse it.

- [ ] **Step 1: Write the failing tests:**
  - `summary`: "4.7" and "1,204 ratings", with sr-only "Rated 4.7 out of 5 from 1,204 ratings". Hidden when the count is 0.
  - `rating required`: Post with no stars → "Choose a rating." and no request.
  - `star input keyboard`: focus the radiogroup and press ArrowRight 3 times → "4 stars" is checked.
  - `post once`: a double click sends one PUT `{ rating: 4, body: "Loved it" }`, then invalidates `qk.reviews.list`, `qk.reviews.mine`, `qk.books.detail` and `qk.home`.
  - `own review shown first with edit and delete`. Delete confirm dialog → DELETE `/api/reviews/{bookId}`.
  - `moderator remove`: with permissions `["review:delete:any"]`, another user's review has "Remove review". The confirm sends DELETE `/api/reviews/id/{id}`. The own review has no "Remove review".
  - `rate limited`: PUT → 429 with message "Too many requests" → toast.
  - `signed out shows Rate this book` → gate "Sign up to rate this book".
  - `pagination`: "Show more reviews" fetches with the cursor.
  - `empty`: "No reviews yet". `formatDate`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): book reviews`.

### Task 6: End-to-end

**Files:** Create `e2e/book.spec.ts`.

- [ ] **Step 1: Write the tests**, from the spec's "Done when" item 2 (`the-silent-signal`, `E2E_USERS.listener`, `E2E_USERS.moderator`), plus axe (both themes) and `no horizontal scroll at 390`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e book`. Expected: PASS after the fixes. Reviews created by the test are deleted in `afterAll` through the API (`DELETE /api/reviews/{bookId}` as the listener).
- [ ] **Step 3:** Commit `test(web): book page e2e`.
