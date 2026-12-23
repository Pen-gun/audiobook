# A4 Admin Imports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/imports`: search LibriVox, start imports (with the copy-to-storage option), and follow the job list with polling.

**Architecture:** The server page calls `requireSection("imports")`. A client `ImportsView` has two sections: `LibrivoxSearch` (query keyed by `q`, run only on submit) and `RecentImports` (infinite query, `refetchInterval` while jobs are active). A small in-memory `titleMemo` map holds the titles of jobs started this session.

**Tech Stack:** Next.js 16, nuqs 2, TanStack Query 5, shadcn Table, Checkbox and Badge.

**Spec:** `docs/superpowers/specs/frontend/admin/a4-imports.md`

## Global Constraints

- Search is submit-only, with no debounce. `q` is trimmed, 1–200 characters.
- Polling interval **5000 ms**, only while any job is QUEUED or RUNNING. Jobs page `limit=20`.
- Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Double-clicking Import** starts one job. The row goes to Starting… on the first click. → Task 1 test.
2. **Leaving the page while polling** stops requests (unmount). → Task 2 test.
3. **A job that finishes between two polls and is already DONE on first load** must not toast. Only transitions seen by this page toast. → Task 2 test `no toast for already done`.
4. **A long `error` text** (500 characters) is clamped and doesn't break the table layout. → Task 2 test.
5. **A search result with `totalTimeSecs` 0** shows "—", not "0 min". → Task 1 test.

---

### Task 1: Search and start import

**Files:** Create `app/(admin)/admin/imports/page.tsx`, `features/admin-imports/api/{use-librivox-search,use-start-import}.ts`, `features/admin-imports/components/{imports-view,librivox-search,result-row,title-memo}.ts(x)`, `features/admin-imports/imports.test.tsx`.

**Interfaces:**
- Consumes: `LibrivoxSearchResult`, `ImportJob`, `qk.admin.imports` (S2). `languageName` (P3). `formatDuration` (S1).
- Produces: `titleMemo: { set(externalId: string, title: string): void; get(externalId: string): string | undefined }`. `useStartImport()`, which on success prepends the job into page 0 of `qk.admin.imports.list`.

- [ ] **Step 1: Write the failing tests:**
  - `empty search no request`.
  - `trims q`.
  - Row states, including `double click starts one job`.
  - `zero length shows dash`.
  - The copy toggle is sent (`copyToStorage: true`).
  - 409 → "Imported" plus the toast "This book is already imported or being imported.".
  - 502 → "LibriVox isn't responding. Try again in a minute." with Try again.
  - No results → `Nothing on LibriVox matches "zzz".`.
  - Initial hint copy.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-imports`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): librivox search and import`.

### Task 2: Recent imports with polling

**Files:** Create `features/admin-imports/api/use-import-jobs.ts`, `features/admin-imports/components/{recent-imports,job-status-badge}.tsx`. Extend the tests.

**Interfaces:**
- Produces: `useImportJobs()`, an infinite query with `refetchInterval: (q) => anyActive(q) ? 5000 : false`. `useJobTransitions(jobs)` toasts only on a RUNNING/QUEUED → DONE change observed since mount.

- [ ] **Step 1: Write the failing tests** (fake timers):
  - The badge mapping for the 4 statuses.
  - `polls while running`: a second request at 5000 ms.
  - `stops polling when done`.
  - `stops on unmount`.
  - `done transition toasts` "Import finished. The book is ready as a draft." with action Open → `/admin/books/{bookId}`.
  - `no toast for already done`.
  - Failed error clamp plus "Show error".
  - Title order: `job.title`, else `titleMemo`, else "#4711"; the id "#4711" always shows.
  - Empty and error copy. Load more.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): recent imports with polling`.

### Task 3: End-to-end

**Files:** Create `e2e/admin-imports.spec.ts`.

- [ ] **Step 1: Write the tests:**
  - The offline 502 case via `page.route`.
  - The moderator gets a 404.
  - The `@network` real search, skipped when `process.env.E2E_OFFLINE === "1"`.
  - axe.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-imports`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin imports e2e`.
