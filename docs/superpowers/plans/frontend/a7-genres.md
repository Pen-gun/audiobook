# A7 Admin Genres Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/genres`: list, add, rename (with the link-change warning) and delete genres.

**Architecture:** The server page calls `requireSection("genres")`. A client `GenresView` uses a `useGenres({ all: true })` query plus three mutations. Inline rename reuses the editable-title pattern from A3 by extracting `InlineTitleEdit` into `components/admin/inline-title-edit.tsx`.

**Tech Stack:** Next.js 16, TanStack Query 5, React Hook Form + zod, shadcn Table, DropdownMenu and Dialog.

**Spec:** `docs/superpowers/specs/frontend/admin/a7-genres.md`

## Global Constraints

- Name 1–60 characters, trimmed. No pagination.
- Invalidate `qk.genres`, `qk.home` and `["books"]` after writes.
- Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Case-only rename** ("fiction" → "Fiction") gives the same slug. The API may 409 against itself or succeed. Either way the UI must show the API's result, not assume success. → Task 1 test with both mocked outcomes.
2. **A name made only of symbols** ("!!!") → the 400 mapping. → Task 1 test.
3. **Adding while a rename is open** keeps both inputs independent. → Task 1 test.
4. **Sort order** after add and rename is by name, case-insensitive like the API's (Postgres `ORDER BY name`), so re-sort with `localeCompare`. → Task 1 test.
5. **A long slug** in the LINK column truncates with a `title` attribute. → Task 1 test.

---

### Task 1: Genres page

**Files:** Create `app/(admin)/admin/genres/page.tsx`, `features/admin-genres/api/{use-create-genre,use-rename-genre,use-delete-genre}.ts`, `features/admin-genres/components/{genres-view,genres-table,delete-genre-dialog}.tsx`, `components/admin/inline-title-edit.tsx`, `features/admin-genres/genres.test.tsx`. Modify `features/admin-chapters/components/chapter-row.tsx` to use `InlineTitleEdit`.

**Interfaces:**
- Consumes: `useGenres` (P2, `features/genres/api/use-genres.ts`) with `{ all: true }`.
- Produces: `<InlineTitleEdit value maxLength onSave(value): Promise<void> onCancel helper? />`.

- [ ] **Step 1: Write the failing tests:**
  - Add → POST `{ name: "Poetry" }`, the row is placed in name order, toast "Genre added.".
  - `GENRE_EXISTS` → "A genre with this name already exists.".
  - "!!!" → 400 → "Use at least one letter or number.".
  - Rename warning only when `bookCount > 0`.
  - Rename success toast. Both outcomes of a case-only rename.
  - Delete dialog bodies, DELETE, and the toast.
  - Add and rename inputs are independent.
  - Long slug truncates with a `title` attribute.
  - Empty and error copy.
  - Rerun the A3 chapter-row tests after the refactor.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-genres features/admin-chapters`. Expected: FAIL (genres).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS (both).
- [ ] **Step 5:** Commit `feat(web): admin genres`.

### Task 2: End-to-end

**Files:** Create `e2e/admin-genres.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe. `afterAll` deletes any "Test Genre*".
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-genres`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin genres e2e`.
