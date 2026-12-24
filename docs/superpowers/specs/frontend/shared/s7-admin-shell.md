# S7 Admin shell

**Piece id:** S7 · **Needs:** S3 · **Used by:** A1–A7
**Read with:**
- [Design system](../2026-12-24-design-system.md) §4 (admin may be full width with a 240px sidebar), §8.8–§8.11
- [S2](s2-api-auth.md): `getServerMe`, `usePermissions`, `<Can>`
- [S4](s4-navbar.md): `ADMIN_PERMISSIONS`, `useSignOut` (from S5)
- [Platform spec](../../2026-12-22-audiobook-platform-design.md) §7 (permissions) and §9 (admin)

## Purpose and audience

S7 is the frame for everything under `/admin`. It provides:
- a server-side guard: no admin permission → 404
- a sidebar that shows only the sections the user may use
- a shared page header
- a phone fallback

**Audience:** super admin, moderators, and (phase 3) authors. Anyone holding a permission in `ADMIN_PERMISSIONS`. Listeners never see it.

## Section map (permission → section)

| Section | Route | Shown when the user can… |
|---|---|---|
| Books | `/admin/books` | any of `book:create`, `book:update:own`, `book:update:any`, `book:publish` |
| Imports | `/admin/imports` | `book:import` |
| Genres | `/admin/genres` | `genre:manage` |
| Users | `/admin/users` | `user:read` |
| Roles | `/admin/roles` | `role:manage` |

This map lives in `features/admin/sections.ts` as `ADMIN_SECTIONS: { key, label, href, icon, anyOf: PermissionKey[] }[]`. It is the single source for the sidebar, the `/admin` redirect and each page's guard. Icons: `BookOpen`, `Download`, `Tags`, `Users`, `ShieldCheck`.

## Wireframes

**Desktop (≥ lg)**
```
┌──────────────┬─────────────────────────────────────────────────────────────────┐
│ Earmark      │  Books                                         [New book]       │ ← AdminPageHeader
│ ADMIN        │  Add, edit and publish books.                                   │   h1 serif + small muted
│              │ ─────────────────────────────────────────────────────────────── │
│ ▌Books       │                                                                 │
│  Imports     │                     page content (A1–A7)                        │
│  Genres      │                                                                 │
│  Users       │                                                                 │
│  Roles       │                                                                 │
│              │                                                                 │
│              │                                                                 │
│ ──────────── │                                                                 │
│ ← Back to    │                                                                 │
│   Earmark    │                                                                 │
│ (PL) Paras   │                                                                 │
│   Sign out   │                                                                 │
└──────────────┴─────────────────────────────────────────────────────────────────┘
 sidebar 240px, --card, right rule --border; content padding 32px, max width 1200px
 active item: --accent bg, --accent-foreground text, 2px --primary bar on the left, aria-current="page"
```

**Tablet and phone (< lg)**
```
┌──────────────────────────────────────────┐
│ ☰  Earmark Admin · Books                 │  56px top bar; ☰ opens a left Sheet with the sidebar content
└──────────────────────────────────────────┘
│ Books                         [New book] │
│ Add, edit and publish books.             │
│ … content, 16px gutters …                │
```

## Components and copy

| Element | Detail |
|---|---|
| Wordmark | **Earmark** (Newsreader 500, 20px) with **ADMIN** under it in the `label` style. Links to `/admin`. |
| Nav items | Labels **Books**, **Imports**, **Genres**, **Users**, **Roles**. 40px rows, `small` 500. |
| Back link | **Back to Earmark** → `/`, with an `ArrowLeft` icon. |
| User block | Avatar 28px + name (`small`, truncated). **Sign out** link-button (`useSignOut`). |
| `AdminPageHeader` | Props `{ title: string; description?: string; actions?: ReactNode }`. The title is the page's `h1` (serif, `h1` size on desktop, `h2` size below `md`). The description is `small` muted. Actions sit on the right (≥ md) or under the description (phone). A bottom rule follows, with 24px spacing. |
| Phone top bar | `☰` (`aria-label="Admin menu"`), then **Earmark Admin · {section label}**. |
| `/admin` index | Server redirect to the first section in `ADMIN_SECTIONS` order that the user can open. |
| Document title | `"{Section} · Admin · Earmark"` through `metadata.title` in each page. |

## Guarding

- `app/(admin)/admin/layout.tsx` (server):
  1. `const me = await getServerMe()`. `null` → `redirect("/sign-in?returnTo=" + encodeURIComponent(currentPath))`. The path comes from a `x-pathname` header set in `proxy.ts` (the Next 16 name for middleware).
  2. `const perms = await getServerPermissions()`.
  3. No section allowed → `notFound()`. The route's existence isn't revealed.
- Each section page calls `await requireSection("books" | "imports" | "genres" | "users" | "roles")` at its top. It calls `notFound()` when the user lacks that section's `anyOf`.
- `getServerPermissions(): Promise<Permissions | null>` is a server-only fetch of `GET /api/me/permissions`, forwarding cookies. It lives in `lib/server/session.ts` next to `getServerMe`.
- The client sidebar uses `usePermissions()`, so it updates live if roles change. The server guard is the real gate. The API checks every call anyway.
- `SectionGate` is the live half of `requireSection`. When the open section is lost, it hides the content and goes to the first section still allowed, else `/`. A `FORBIDDEN` answer rereads the permissions. When the session has ended, the server page is asked again and redirects to sign-in. Permissions that could not be read change nothing.

## Data

| Endpoint | Fields |
|---|---|
| `GET /api/me` | `user.name`, `user.image`, `user.email` |
| `GET /api/me/permissions` | `isSuperAdmin`, `permissions` |

## States

| State | Behaviour |
|---|---|
| Loading | The server guard runs before render, so the shell never shows a loading state. Section content handles its own loading (A1–A7). |
| No access | 404 page (S3's `not-found`). |
| Signed out | Redirect to sign-in with `returnTo`. |
| Error (API down during guard) | `getServerMe` → `null`, so a redirect to sign-in, which shows its own error on submit. |

## Done when

1. Vitest:
   - `ADMIN_SECTIONS` filtering: a moderator (`book:publish`, `review:delete:any`, `user:read`) sees Books and Users only.
   - A super admin sees all five.
   - `firstAllowedSection` returns `/admin/books` for a moderator and `null` for a listener.
2. Playwright:
   - `E2E_USERS.listener` visiting `/admin` gets 404.
   - Signed out, `/admin/users` redirects to `/sign-in?returnTo=%2Fadmin%2Fusers`.
   - `E2E_USERS.moderator` at `/admin` lands on `/admin/books`, and `/admin/roles` is 404 for them.
   - The super admin sees all five items.
3. At 390px the ☰ sheet opens the nav. axe is clean.

## Open questions

None.
