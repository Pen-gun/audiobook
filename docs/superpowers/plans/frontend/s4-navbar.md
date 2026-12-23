# S4 Navbar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace S3's navbar stub with the real header: wordmark, three links, search, theme, sign-in or account menu, and a phone menu sheet.

**Architecture:** `Navbar` is a client component (it needs `usePathname`, `useMe` and `usePermissions`) split into small parts: `NavLinks`, `NavSearch`, `AccountMenu`, `MobileMenu`. Admin visibility uses the shared `ADMIN_PERMISSIONS` constant.

**Tech Stack:** Next.js 16, shadcn DropdownMenu, Sheet and Avatar, lucide-react, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/frontend/shared/s4-navbar.md`

## Global Constraints

- Keep the export `Navbar` with no props, in `components/navbar/navbar.tsx`.
- Height 64px. Container max 1280px, gutters 16/24/32px. One `<header>` element containing `<nav aria-label="Main">`.
- Copy and URLs exactly as in the spec. Search placeholder: **Search by title, author or narrator**.
- `ADMIN_PERMISSIONS` lives in `features/access-control/admin-permissions.ts` and is exported for S7.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Very long user names or no name:** a 60-character name must truncate in the menu, and an empty name shows the first letter of the email as initials. → Task 2 test `initials fallback`.
2. **Whitespace-only search** must go to `/browse`, not `/browse?q=%20%20`. → Task 1 test `blank search goes to browse`.
3. **Active state on nested routes:** `/books/x` highlights no link. `/library?tab=finished` highlights Library. → Task 1 test `active link matching`.
4. **Sign-out while a request is in flight:** the cached `me` must be cleared so the navbar doesn't flash the old avatar. → Task 2 test `sign out clears user`.
5. **Broken avatar image URL:** fall back to initials. → Task 2 test `avatar falls back on error` (Radix Avatar fallback).

---

### Task 1: Links, search and layout

**Files:** Create `components/navbar/{navbar,nav-links,nav-search}.tsx`, `features/access-control/admin-permissions.ts`, `components/navbar/navbar.test.tsx`.

**Interfaces:**
- Consumes: `useMe` (S2), `ThemeToggle` (S1).
- Produces: `ADMIN_PERMISSIONS: readonly PermissionKey[]` (exact list in the spec). `isActive(pathname: string, href: string): boolean` in `components/navbar/is-active.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `active link matching`: `isActive("/", "/")` is true and `isActive("/browse", "/")` is false. `isActive("/library", "/library")` is true. `isActive("/books/x", "/browse")` is false.
  - `signed out shows sign in and sign up`: links `/sign-in?returnTo=%2F` and `/sign-up?returnTo=%2F`. No "Library" link.
  - `search submit`: type "moby dick", press Enter → `push("/browse?q=moby%20dick")`.
  - `blank search goes to browse`: "   " → `push("/browse")`.
  - `search hidden on /browse`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test components/navbar`. Expected: FAIL.
- [ ] **Step 3:** Implement. Mock `next/navigation` (`usePathname`, `useRouter`) in the tests.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): navbar links and search`.

### Task 2: Account menu and sign-out

**Files:** Create `components/navbar/account-menu.tsx`, `components/navbar/initials.ts`, extend `navbar.test.tsx`.

**Interfaces:**
- Consumes: `usePermissions`, `authClient.signOut`, `refreshAuthState` (S2), `ADMIN_PERMISSIONS`.
- Produces: `initials(name: string, email: string): string` (1–2 uppercase letters).

- [ ] **Step 1: Write the failing tests:**
  - `initials fallback`: `initials("Paras Limbu","p@x.com") === "PL"`, `initials("","zoe@x.com") === "Z"`, `initials("Madonna","m@x") === "M"`.
  - `listener menu has no Admin`. `publisher menu has Admin` (permissions `["book:publish"]`), linking to `/admin/books`.
  - `sign out clears user`: click **Sign out** → `signOut` called, then `invalidateQueries` called, then `push("/")`.
  - `avatar falls back on error`: an image that fails to load shows the initials text.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): navbar account menu`.

### Task 3: Phone menu, scroll rule, e2e

**Files:** Create `components/navbar/mobile-menu.tsx`, `components/navbar/use-scrolled.ts`, `e2e/navbar.spec.ts`.

**Interfaces:**
- Produces: `useScrolled(threshold = 8): boolean`.

- [ ] **Step 1: Write the failing e2e tests:**
  - `sign out from menu`: sign in with `signInAs(page, E2E_USERS.listener)` (S2 Task 5), open the account menu, choose **Sign out**, and expect the URL `/` and the "Sign in" link to be visible.
  - `mobile menu` (mobile project): tap **Menu**, expect a dialog with links Home and Browse, press `Escape`, expect it hidden.
  - `axe with menu open`: no violations.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test:e2e navbar`. Expected: FAIL.
- [ ] **Step 3:** Implement the mobile menu (bottom Sheet, theme as a 3-option segmented control with `role="radiogroup"`) and the scroll rule.
- [ ] **Step 4:** Run the e2e tests. Expected: PASS. Manual check: at 320px there is no overlap and no horizontal scroll.
- [ ] **Step 5:** Commit `feat(web): navbar mobile menu`.
