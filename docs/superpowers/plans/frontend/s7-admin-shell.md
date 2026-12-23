# S7 Admin Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `/admin` frame: a server-side permission guard, a permission-filtered sidebar, a page header, a phone menu and the section redirect.

**Architecture:** `ADMIN_SECTIONS` is the single source of truth. The server layout guards with `getServerMe` + `getServerPermissions`. Each page re-guards its own section with `requireSection`. The sidebar is a client component using `usePermissions`.

**Tech Stack:** Next.js 16 (server components, `redirect`, `notFound`, `proxy.ts` (Next 16 name for middleware; export `proxy`)), shadcn Sheet and Avatar, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/frontend/shared/s7-admin-shell.md`

## Global Constraints

- The section keys, labels, routes, icons and `anyOf` lists are exactly as in the spec table.
- No access → `notFound()`. Signed out → redirect to `/sign-in?returnTo=…`.
- Sidebar 240px from `lg`. Below that, a 56px top bar with a left Sheet.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Super admin with an empty permission list** must still see every section (`isSuperAdmin` bypass). → Task 1 test `super admin sees all`.
2. **Role removed mid-session:** the next navigation must 404 on the server, even though the client sidebar was cached. → Task 2 e2e covers the server guard on direct navigation.
3. **`returnTo` for deep admin URLs with a query** (`/admin/books?status=DRAFT`) must survive. → Task 2 test `middleware sets x-pathname with search`.
4. **The `/admin` redirect for an author** (`book:create` only) goes to `/admin/books`. → Task 1 test.
5. **API down during the guard:** this must redirect to sign-in, not crash with 500. → Task 2 test `guard treats fetch failure as signed out` (mock `getServerMe` → `null`).

---

### Task 1: Sections model and guard helpers

**Files:** Create `features/admin/sections.ts`, `features/admin/sections.test.ts`. Modify `lib/server/session.ts` (add `getServerPermissions`). Create `features/admin/server/require-section.ts` (`import "server-only"`).

**Interfaces:**
- Produces: `type AdminSectionKey = "books" | "imports" | "genres" | "users" | "roles"`. `ADMIN_SECTIONS`. `allowedSections(p: Permissions): AdminSection[]`. `firstAllowedSection(p: Permissions): string | null`. `getServerPermissions(): Promise<Permissions | null>`. `requireSection(key: AdminSectionKey): Promise<{ me: Me; permissions: Permissions }>` (it calls `notFound()` or `redirect()` itself).

- [ ] **Step 1: Write the failing tests:**
  - `moderator sees books and users`: `allowedSections({ isSuperAdmin: false, permissions: ["book:publish","review:delete:any","user:read"] }).map(s => s.key)` equals `["books","users"]`.
  - `super admin sees all`: `isSuperAdmin: true, permissions: []` → all 5 keys in order.
  - `author first section`: `["book:create"]` → `firstAllowedSection` is `"/admin/books"`.
  - `listener none`: `[]` → `null`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test features/admin/sections`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin sections and guards`.

### Task 2: Layout, sidebar, header, middleware, e2e

**Files:** Create `proxy.ts` (Next 16 name for middleware; export `proxy`) (adds an `x-pathname` header = `pathname + search` for `/admin/:path*`), `app/(admin)/admin/layout.tsx`, `app/(admin)/admin/page.tsx` (the redirect), `features/admin/components/{admin-sidebar,admin-topbar,admin-page-header}.tsx`, `e2e/admin-shell.spec.ts`, `features/admin/layout.test.tsx`.

**Interfaces:**
- Consumes: `getServerMe`, `getServerPermissions`, `usePermissions`, `useSignOut`.
- Produces: `<AdminPageHeader title description? actions? />`, used by A1–A7.

- [ ] **Step 1: Write the failing tests:**
  - Vitest `proxy sets x-pathname with search`: a request to `/admin/books?status=DRAFT` → the response request-headers include `x-pathname: /admin/books?status=DRAFT`.
  - Vitest `guard treats fetch failure as signed out`: with `getServerMe` mocked to `null`, rendering the layout throws Next's redirect to `/sign-in?returnTo=%2Fadmin%2Fbooks`.
  - e2e `listener gets 404 at /admin`. `signed out redirected` (`/admin/users` → URL `/sign-in?returnTo=%2Fadmin%2Fusers`). `moderator lands on books and cannot open roles`. `super admin sees five items` (sidebar links Books, Imports, Genres, Users, Roles).
  - e2e `phone admin menu` (mobile project): tap "Admin menu" → links visible. axe is clean.
- [ ] **Step 2:** Run the tests. Expected: FAIL. Add placeholder section pages (`app/(admin)/admin/{books,imports,genres,users,roles}/page.tsx`), each calling `requireSection` and rendering only `<AdminPageHeader title="…"/>`. A1–A7 replace them.
- [ ] **Step 3:** Implement the layout, sidebar, top bar and header to the spec wireframes.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): admin shell`.
