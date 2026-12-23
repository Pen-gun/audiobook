# P4 Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/library` with the Saved, In progress and Finished tabs, infinite grids, remove with undo, unavailable items, a sign-in guard, and every state.

**Architecture:** The server `page.tsx` guards with `getServerMe` and renders a client `LibraryView`. The `tab` param is a nuqs literal. `useLibraryShelf(shelf)` is an infinite query. It reuses P2's `ResultsGrid` and `LoadMore`.

**Tech Stack:** Next.js 16, nuqs 2, TanStack Query 5, shadcn Tabs, sonner (toast with action).

**Spec:** `docs/superpowers/specs/frontend/pages/p4-library.md`

## Global Constraints

- Tabs and values: `saved` (default), `in_progress`, `finished`. `limit=24`.
- Copy is exactly as in the spec, including all empty states and the toast **Removed from your library.** with **Undo**.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Remove, then Undo after the item has scrolled out of the cache:** Undo must PUT and invalidate, never assume the item is still there. → Task 2 test `undo re-saves`.
2. **An archived book in Finished:** no link and no play, but no crash on a null cover. → Task 2 test `unavailable finished item`.
3. **An invalid tab param** (`?tab=wishlist`) → Saved. → Task 1 test.
4. **Removing the last item** shows the empty state immediately, not an empty grid. → Task 2 test.
5. **Signed-out deep link with a tab** (`/library?tab=finished`): `returnTo` keeps the tab. → Task 1 test `guard keeps tab in returnTo`.

---

### Task 1: Guard, tabs, data hook

**Files:** Create `app/(main)/library/page.tsx`, `features/library/api/use-library-shelf.ts`, `features/library/components/library-view.tsx`, `features/library/library.test.tsx`. Modify `features/player/hooks/use-progress-sync.ts` (add `["library"]` to the invalidations after pause, chapter and close).

**Interfaces:**
- Consumes: `getServerMe`, `qk`, `LibraryItemDto`, `ProgressItem` (S2). `ResultsGrid`, `LoadMore` (P2).
- Produces: `type Shelf = "saved" | "in_progress" | "finished"`. `useLibraryShelf(shelf: Shelf)`.

- [ ] **Step 1: Write the failing tests:**
  - `guard keeps tab in returnTo`: `getServerMe → null` with search `?tab=finished` → redirect to `/sign-in?returnTo=%2Flibrary%3Ftab%3Dfinished`.
  - `invalid tab falls back`: `?tab=wishlist` → the Saved tab has `aria-selected="true"`.
  - `tab change updates url`.
  - `fetches shelf`: the Finished tab → the request has `shelf=finished&limit=24`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/library`. Expected: FAIL.
- [ ] **Step 3:** Implement. `page.tsx` reads `searchParams` to build `returnTo`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): library tabs and data`.

### Task 2: Tiles, remove with undo, states

**Files:** Create `features/library/api/use-remove-saved.ts`, `features/library/components/{library-tile,library-empty}.tsx`. Extend the tests.

**Interfaces:**
- Consumes: `BookTile` (S1), `usePlayBook` (S6), `useToggleSaved` (P3; reuse it for the Undo PUT).

- [ ] **Step 1: Write the failing tests:**
  - `remove optimistic with toast`: click "Remove Moby-Dick from library" → the tile is gone, and `toast` is called with "Removed from your library." and an action "Undo".
  - `undo re-saves`: invoke the action → PUT `/api/library/{id}` and the shelf is invalidated.
  - `remove failure restores`: DELETE 500 → the tile returns.
  - `removing last shows empty`: "Your library is empty".
  - `unavailable finished item`: `available: false`, `coverUrl: null` → no link, the text "No longer available", no Play button.
  - `in-progress resume`: Play → `playBook({ slug }, { chapterId: "c2", positionSec: 300 })`, label "Resume Moby-Dick".
  - The empty copy for each tab, and the error copy.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): library tiles, remove and undo`.

### Task 3: End-to-end

**Files:** Create `e2e/library.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe and arrow-key tab navigation.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e library`. Expected: PASS after the fixes. Clean up the saved items in `afterAll`.
- [ ] **Step 3:** Commit `test(web): library e2e`.
