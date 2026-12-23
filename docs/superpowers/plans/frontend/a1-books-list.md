# A1 Admin Books List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/books`: a searchable, status-filtered, paginated table of books (a list on phone), with permission-gated header actions.

**Architecture:** The server page calls `requireSection("books")` and renders a client `AdminBooksView`. nuqs holds `q` and `status`. `useAdminBooks` is an infinite query. The table and list are presentational.

**Tech Stack:** Next.js 16, nuqs 2, TanStack Query 5, shadcn Table, Select and DropdownMenu.

**Spec:** `docs/superpowers/specs/frontend/admin/a1-books-list.md`

## Global Constraints

- `limit=24`, search debounce **300ms**. Copy and columns are exactly as in the spec.
- Dates: `Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })`. Use `formatDate` from `lib/format.ts` (P3). If P3 isn't merged yet, create it there with exactly that signature.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **An invalid `status` in the URL** (`?status=deleted`) → treated as all statuses. The API would 400 otherwise. → Task 1 test.
2. **Row click versus menu click:** opening `⋯` must not navigate. → Task 2 test `menu click does not navigate`.
3. **Very long titles** truncate to one line with a `title` attribute and don't widen the table. → Task 2 test.
4. **Own-only users** (authors) see only what the API returns, and the UI adds no client filtering. → by design. Task 1 test asserts no `ownerId` param is sent.
5. **Keyboard:** the row is not a focus trap. Tab goes title link → menu button → the next row. → Task 2 test.

---

### Task 1: Data and params

**Files:** Create `features/admin-books/api/use-admin-books.ts`, `features/admin-books/hooks/use-admin-books-params.ts`, `features/admin-books/admin-books-list.test.tsx`.

**Interfaces:**
- Produces: `useAdminBooksParams(): [{ q: string | null; status: BookStatus | null }, setters]`. `useAdminBooks(params)`.

- [ ] **Step 1: Write the failing tests:**
  - `sends q and status`: the request query is `q=sig&status=DRAFT&limit=24`, with no `ownerId`.
  - `invalid status ignored`: `?status=deleted` → no `status` param.
  - `load more uses cursor`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-books/admin-books-list`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin books data`.

### Task 2: View

**Files:** Modify `app/(admin)/admin/books/page.tsx`. Create `features/admin-books/components/{admin-books-view,books-table,books-list-mobile,book-row-menu}.tsx`. Extend the tests.

**Interfaces:**
- Consumes: `AdminPageHeader` (S7), `StatusBadge`, `EmptyState`, `SectionError`, `formatDuration` (S1), `Can` (S2).

- [ ] **Step 1: Write the failing tests:**
  - `renders columns`: the fixture row shows "The Silent Signal", "Ada Author · LibriVox", "Published", "3", "1 h 12 min", "12 Dec 2026".
  - `view on site only for published`.
  - `menu click does not navigate`: open `⋯` → `router.push` not called.
  - `row click navigates`: click the status cell → `push("/admin/books/b1")`.
  - `truncates long titles`: the cell has class `truncate` and a `title` attribute.
  - `tab order`: title link → "Actions for The Silent Signal" → the next row's link.
  - `header actions gated`.
  - `empty` / `filtered empty` / `error` copy.
  - `table caption Books`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Below `md`, render `BooksListMobile` instead of the table.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin books list`.

### Task 3: End-to-end

**Files:** Create `e2e/admin-books-list.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe and the 390px list.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-books-list`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin books list e2e`.
