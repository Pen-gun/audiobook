# A5 Admin Users Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/users` (search list) and `/admin/users/[id]` (detail with the roles editor and ban/unban), all permission-gated.

**Architecture:** The server pages call `requireSection("users")`. The detail page fetches the user with `serverFetchApi` (404 → `notFound`). The client cards are gated with `<Can>`. Mutations write the response into the detail cache.

**Tech Stack:** Next.js 16, nuqs 2, TanStack Query 5, shadcn Table, Checkbox, Dialog and Avatar.

**Spec:** `docs/superpowers/specs/frontend/admin/a5-users.md`

## Global Constraints

- `limit=24`, debounce **300ms**. Copy is exactly as in the spec.
- The gates are `user:read` (section), `role:manage` (roles card), `user:ban` (access card).
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Removing every role** (an empty `roleIds`) is allowed by the API. Save must send `[]`, not skip it. → Task 2 test.
2. **An admin removing their own `role:manage` role:** after Save, their permissions change. Refetch `qk.permissions`, and if the section is no longer allowed, the next navigation 404s. Don't crash on the stale UI. → Task 2 test `refetches own permissions`.
3. **A ban on a user who is already banned elsewhere** (stale page): the API keeps the original `bannedAt`. The UI shows the returned state. → Task 2 test.
4. **An email with no name** (Google accounts can lack one): avatar initials come from the email. → Task 1 test `initials fallback`.
5. **A search with `%` or `_`** passes through URL-encoded. → Task 1 test.

---

### Task 1: List

**Files:** Create `app/(admin)/admin/users/page.tsx`, `features/admin-users/api/use-admin-users.ts`, `features/admin-users/components/{users-view,users-table,user-status-badges}.tsx`, `features/admin-users/users.test.tsx`.

**Interfaces:**
- Consumes: `AdminUser`, `qk.admin.users.list` (S2). `initials` (S4). `formatDate` (`lib/format.ts`).
- Produces: `<UserStatusBadges user variant="list" | "detail" />`.

- [ ] **Step 1: Write the failing tests:**
  - Cells: "Listener", "Super admin", "None", "Banned", "Active", "Unverified".
  - `initials fallback`: name "" and email "zed@x.io" → "Z".
  - Search debounce sets `q`. `%` → `q=%25`.
  - Empty-search copy with "Clear search". Error copy.
  - Row link `/admin/users/u1`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-users`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin users list`.

### Task 2: Detail, roles and access

**Files:** Create `app/(admin)/admin/users/[id]/page.tsx`, `features/admin-users/api/{use-admin-user,use-set-user-roles,use-ban-user}.ts`, `features/admin-roles/api/use-admin-roles.ts` (shared with A6), `features/admin-users/components/{user-header,roles-card,access-card}.tsx`. Extend the tests.

**Interfaces:**
- Produces: `useAdminRoles(enabled: boolean)` → `UseQueryResult<AdminRole[]>` (A6 reuses it). `useBanUser(id)` → `{ ban, unban }`.

- [ ] **Step 1: Write the failing tests:**
  - Roles card only with `role:manage`, else a read-only list.
  - Save disabled until changed.
  - An empty selection sends `{ roleIds: [] }`.
  - Toast "Roles updated.".
  - `refetches own permissions` when editing self.
  - `UNKNOWN_ROLE` toast plus a roles refetch.
  - Ban dialog title "Ban Ada Listener?" → POST `/ban` → toast "Ada Listener is banned.". Unban → "Ada Listener can sign in again.".
  - Ban hidden for self ("You can't ban yourself.") and super admin ("Super admins can't be banned.").
  - Shows the returned `bannedAt`.
  - 404 → `notFound`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin user detail`.

### Task 3: End-to-end

**Files:** Create `e2e/admin-users.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe. `afterAll` restores Ada's roles to Listener only and leaves `banned@e2e.test` banned.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-users`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin users e2e`.
