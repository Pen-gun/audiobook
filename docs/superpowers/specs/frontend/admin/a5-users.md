# A5 Admin: users (`/admin/users`, `/admin/users/[id]`)

**Piece id:** A5 · **Needs:** S7 · **Routes:** `app/(admin)/admin/users/page.tsx`, `app/(admin)/admin/users/[id]/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.2, §8.9, §8.10, §8.11
- [S2](../shared/s2-api-auth.md): `AdminUser`, `AdminRole`, `qk.admin.users.*`, `qk.admin.roles`, `<Can>`, `useMe`
- [S7](../shared/s7-admin-shell.md): `requireSection("users")`
- API: `apps/api/src/features/admin-users/`

## Purpose and audience

Find people, see their roles and status, change roles, and ban or unban.

| Permission | Can |
|---|---|
| `user:read` (moderator, super admin) | List, search and view users |
| `role:manage` | Change a user's roles |
| `user:ban` | Ban and unban. The API refuses to ban yourself or a super admin (`CANNOT_BAN`). |

## Wireframes

**List**
```
 Users
 Find people, change roles and manage access.
 [🔍 Search name or email            ]
 ┌──────────────────────────────┬──────────────────────┬──────────────┬──────────────┐
 │ NAME                         │ ROLES                │ STATUS       │ JOINED       │
 │ (AL) Ada Listener            │ Listener             │ ● Active     │ 12 Dec 2026  │
 │      listener@e2e.test       │                      │              │              │
 │ (SA) Super Admin             │ Super admin          │ ● Active     │ 1 Dec 2026   │
 │ (BU) Banned User             │ Listener             │ ● Banned     │ 3 Dec 2026   │
 │                              │                      │ ○ Unverified │              │
 └──────────────────────────────┴──────────────────────┴──────────────┴──────────────┘
 [Load more]
```
Phone: a stacked list with the avatar, name, email and badges.

**Detail**
```
 ← Users
 (AL)  Ada Listener                                   ● Active  ○ Email not verified
       listener@e2e.test · Joined 12 Dec 2026
 ┌ Roles ──────────────────────────────────────────┐
 │ ☑ Listener     Built-in                         │   (system roles labelled "Built-in")
 │ ☐ Moderator                                     │
 │ ☐ Author                                        │
 │                                   [Save roles]  │
 └─────────────────────────────────────────────────┘
 ┌ Access ─────────────────────────────────────────┐
 │ Banning signs them out everywhere and blocks    │
 │ sign-in until you unban them.                   │
 │ [Ban user]                                      │
 └─────────────────────────────────────────────────┘
```

## Components and copy

**List**

| Element | Copy and behaviour |
|---|---|
| Header | **Users** / **Find people, change roles and manage access.** |
| Search | sr-only label **Search users**, placeholder **Search name or email**, 300ms debounce, nuqs `q` |
| NAME | Avatar 32px (image or `initials`), name, email (muted). The row links to `/admin/users/{id}`. |
| ROLES | Role names joined by `, `. A super admin shows **Super admin** (plus any roles). No roles → **None** (muted). |
| STATUS | `bannedAt` → **Banned** (destructive), else **Active** (success). Plus **Unverified** (neutral) when `!emailVerified`. |
| JOINED | `createdAt` `d MMM yyyy` |

**Detail**

| Element | Copy and behaviour |
|---|---|
| Header | Back **← Users**. Avatar 56px, h1 name, badges as in the list (**Email not verified** wording here). Meta `{email} · Joined {date}`. Banned: plus **Banned {date}** from `bannedAt`. |
| Roles card (`<Can perm="role:manage">`; otherwise a read-only list of role names) | A checkbox per role from `GET /api/admin/roles`, with label `name`, and **Built-in** (small, muted) when `isSystem`. **Save roles** is disabled until the selection changes. Ticks are kept as changes over the latest roles, so a refetch shows what others did and keeps your own changes. Save reads the user again, makes the changes to that and sends `PUT { roleIds }`, so a role removed elsewhere is not given back (a write between that read and the PUT can still be lost; only the API could prevent it). Toast **Roles updated.** The super admin's own record shows the note **Super admins have every permission, whatever their roles.** |
| Access card (`<Can perm="user:ban">`) | Active: body **Banning signs them out everywhere and blocks sign-in until you unban them.** + **Ban user** (destructive) → dialog **Ban {name}?** / **They'll be signed out now and can't sign in again until you unban them.** / **Ban user** + **Cancel** → toast **{name} is banned.** Banned: body **{name} can't sign in.** + **Unban user** (secondary) → toast **{name} can sign in again.** Hidden for yourself and for super admins (the API would refuse them), with the note **You can't ban yourself.** / **Super admins can't be banned.** |
| Removing your own access | Saving a change that takes the last role with `role:manage` from yourself asks first: **Remove your own access to roles?** / **You won't be able to manage roles any more, and you can't undo this yourself. Someone else who manages roles would have to give it back.** / **Save roles** + **Cancel**. Super admins are not asked. |
| Banned super admin | Still gets **Unban user**: the API allows it. |
| Errors | `CANNOT_BAN` → toast with the API message. `UNKNOWN_ROLE` → toast **That role no longer exists. Reload and try again.** and refetch roles. A 400 without a code → **That couldn't be saved. Check your changes and try again.** |

## Data

| Endpoint | Fields |
|---|---|
| `GET /api/admin/users?q&cursor&limit=24` | `Paginated<AdminUser>`: `id`, `name`, `email`, `image`, `emailVerified`, `isSuperAdmin`, `bannedAt`, `createdAt`, `roles[{id,key,name}]` |
| `GET /api/admin/users/:id` | `{ user: AdminUser }`. 404 `USER_NOT_FOUND` → `notFound()` |
| `PUT /api/admin/users/:id/roles` | `{ roleIds }` → `{ user }` |
| `POST /api/admin/users/:id/ban` / `unban` | → `{ user }` |
| `GET /api/admin/roles` | `roles: AdminRole[]` (only with `role:manage`) |

After writes: set `qk.admin.users.detail(id)` from the response and invalidate `["admin","users"]`. Roles changes also invalidate `qk.admin.roles` (`userCount` changes).

## States

| State | Behaviour |
|---|---|
| List loading | 8 skeleton rows |
| List empty (with search) | **No users match "{q}".** with **Clear search**, also announced |
| List error | **We couldn't load users.** |
| Detail | Server-fetched. 404 → not-found page. |
| Roles loading | 3 skeleton checkboxes. Error: **We couldn't load roles.** with Try again |
| Saving | Button `loading` |

## Done when

1. Vitest:
   - List cells: roles join, Super admin, None, status badges, Unverified.
   - Search debounce.
   - Detail: the roles card appears only with `role:manage`, otherwise a read-only list.
   - Save is disabled until changed, then sends PUT with the ids and the toast.
   - The ban dialog sends POST ban and the toast, and the Unban path.
   - Ban is hidden for self and super admin, with the notes.
   - `UNKNOWN_ROLE` handling. 404 detail.
2. Playwright (super admin):
   - Find "Ada Listener", give the Moderator role, and the list shows it. Remove it.
   - Ban `E2E_USERS.banned` (already banned in the fixture), unban, then ban again.
   - The moderator can view users but sees no Roles checkboxes and no Ban button.
3. axe is clean on the list, detail and dialog.

## Open questions

None.
