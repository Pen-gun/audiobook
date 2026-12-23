# A6 Admin Roles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/admin/roles`: a role list with a master-detail editor for name and permissions, plus create and delete, respecting the system-role rules.

**Architecture:** The server page calls `requireSection("roles")`. The client `RolesView` reads `?role` (nuqs) and renders `RoleList` and `RoleEditor` (RHF + `roleBody` from `@audiobook/shared`). Permissions are grouped by a pure `groupPermissions()`.

**Tech Stack:** Next.js 16, nuqs 2, TanStack Query 5, React Hook Form + zod, shadcn Checkbox and Dialog.

**Spec:** `docs/superpowers/specs/frontend/admin/a6-roles.md`

## Global Constraints

- Name 1–50 characters, trimmed. System roles: no rename, no delete. Permissions are editable.
- Group order: BOOKS, GENRES, REVIEWS, PEOPLE.
- Copy is exactly as in the spec.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Saving a system role** must not send `name` (the API would 409 if it differed, and it can't differ here). Send `permissionKeys` only. → Task 2 test.
2. **A permission key from the API that isn't in a known group** (added later) shows under an **OTHER** group, never dropped. → Task 1 test.
3. **Deep link to a deleted role** (`?role=gone`) → no selection, no crash. → Task 1 test.
4. **Removing `role:manage` from your only managing role:** after saving, the next permissions refetch hides the section. The page should show the not-found page on the next navigation, not throw. → Task 2 test checks that `qk.permissions` is invalidated.
5. **Pressing Enter in the Name field** submits once and doesn't toggle a checkbox. → Task 2 test.

---

### Task 1: List and grouping

**Files:** Create `app/(admin)/admin/roles/page.tsx`, `features/admin-roles/group-permissions.ts`, `features/admin-roles/api/use-permissions-catalog.ts`, `features/admin-roles/components/{roles-view,role-list}.tsx`, `features/admin-roles/roles.test.tsx`.

**Interfaces:**
- Consumes: `useAdminRoles` (A5). `qk.admin.permissions`.
- Produces: `groupPermissions(list: { key: string; description: string }[]): { label: "BOOKS" | "GENRES" | "REVIEWS" | "PEOPLE" | "OTHER"; items: { key; description }[] }[]` (empty groups are omitted).

- [ ] **Step 1: Write the failing tests:**
  - `groupPermissions` puts all 12 keys in the spec groups, and an unknown `audit:read` → OTHER.
  - List text "Moderator", "Built-in", "3 permissions · 2 people", plus "1 permission · 1 person".
  - `?role=r2` is selected.
  - `?role=gone` → "Select a role to see what it can do.".
  - Error copy.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin-roles`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin roles list`.

### Task 2: Editor, create, delete

**Files:** Create `features/admin-roles/api/{use-create-role,use-update-role,use-delete-role}.ts`, `features/admin-roles/components/{role-editor,delete-role-dialog}.tsx`. Extend the tests.

- [ ] **Step 1: Write the failing tests:**
  - System role: name disabled with "Built-in roles can't be renamed.", no "Delete role".
  - Saving a system role sends a body with `permissionKeys` and no `name`.
  - Custom role save → PATCH `{ name, permissionKeys }`, toast "Role saved.", and `qk.permissions` invalidated.
  - The `role:manage` warning copy.
  - New role → POST → `?role=new-id` and the toast "Role created.".
  - `ROLE_EXISTS` → the field error.
  - Delete dialog "Delete the Author role?" with "2 people will lose…" and the 0-people variant.
  - Unsaved switch → "Discard changes to Moderator?".
  - `enter submits once`.
  - `ROLE_NOT_FOUND` → toast and the selection cleared.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin role editor`.

### Task 3: End-to-end

**Files:** Create `e2e/admin-roles.spec.ts`.

- [ ] **Step 1: Write the tests** from the spec's "Done when" item 2, plus axe. `afterAll` deletes "Narrator team" if it still exists.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e admin-roles`. Expected: PASS.
- [ ] **Step 3:** Commit `test(web): admin roles e2e`.
