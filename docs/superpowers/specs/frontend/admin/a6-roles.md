# A6 Admin: roles (`/admin/roles`)

**Piece id:** A6 · **Needs:** A5 (`useAdminRoles`) · **Route:** `app/(admin)/admin/roles/page.tsx`
**Read with:**
- [Design system](../2026-12-24-design-system.md) §8.2, §8.9, §8.10
- [S2](../shared/s2-api-auth.md): `AdminRole`, `qk.admin.roles`, `qk.admin.permissions`, `qk.permissions`
- [S7](../shared/s7-admin-shell.md): `requireSection("roles")`
- API: `apps/api/src/features/admin-roles/`. System roles (`isSystem`) can't be renamed or deleted (`SYSTEM_ROLE` 409), but their permissions can be changed.

## Purpose and audience

Create roles, choose their permissions, rename them, and delete them. Needs `role:manage`.

## Wireframe

**Desktop: list on the left (4 columns), editor on the right (8 columns)**
```
 Roles                                                           [New role]
 Choose what each role can do. People get permissions from all their roles.
 ┌ ROLES ───────────────┐  ┌ Moderator ──────────────────────────────────────┐
 │ Listener   Built-in  │  │ Name  [Moderator              ]                 │
 │   0 permissions · 12 │  │                                                 │
 │ ▌Moderator Built-in  │  │ BOOKS                                           │
 │   3 permissions · 2  │  │ ☐ book:create       Create books                │
 │ Author     Built-in  │  │ ☑ book:publish      Publish and unpublish books │
 │   3 permissions · 0  │  │ …                                               │
 └──────────────────────┘  │ REVIEWS  ☑ review:delete:any  Remove any review │
                           │ PEOPLE   ☑ user:read …                           │
                           │                   [Delete role]  [Save changes] │
                           └─────────────────────────────────────────────────┘
```
The left list shows `{n} permissions · {userCount} people`. The selected role is in the URL (`?role={id}`, nuqs). Phone: the list is shown first, and choosing a role opens the editor in place of the list with a back link **← Roles**; the page header stays. Focus goes to the editor's heading, and on return to the role in the list. `?role=new` is the empty editor.

## Components and copy

| Element | Copy and behaviour |
|---|---|
| Header | **Roles** / **Choose what each role can do. People get permissions from all their roles.** · **New role** (primary) |
| Role list item | Name, **Built-in** (small, muted) when `isSystem`, then `{permissionKeys.length} permissions · {userCount} people` (singular forms **1 permission**, **1 person**). |
| Editor: Name | Label **Name**, 1–50 characters after trimming → **Enter a name.** / **Use 50 characters or fewer.** Disabled for system roles, with the helper **Built-in roles can't be renamed.** |
| Editor: permissions | The checkbox groups below. Each row shows the `key` in mono `caption` and the `description` from `GET /api/admin/permissions` as the label. |
| Groups (by key prefix) | **BOOKS** (`book:*`) · **GENRES** (`genre:*`) · **REVIEWS** (`review:*`) · **PEOPLE** (`user:*`, `role:*`) |
| Warning | When `role:manage` is checked: helper **People with this permission can give themselves any permission.** (`--warning`). On the Listener role it goes on: **Every new account gets this role, so that would be everyone who signs up.** |
| Permission that no longer exists | A key the role has but the catalogue lacks shows under **OTHER** as **Unknown permission**. While ticked: **This permission no longer exists. Untick it to save.** |
| Stale edits | Ticks are kept as changes over the latest version of the role. Save sends only what was changed (`name`, `permissionKeys` or both) and, for permissions, reads the roles again first and makes the changes to that. A write between that read and the PATCH can still be lost; only the API could prevent it. |
| Removing your own access | Unticking `role:manage` on the role that gives it to you, when no other role of yours does, asks first. Copy as in A5, with **Save changes**. Super admins are not asked. |
| Save | **Save changes** (disabled until dirty) → `PATCH { name?, permissionKeys }` → toast **Role saved.** |
| New role | Opens the editor empty (title **New role**). **Create role** → `POST { name, permissionKeys }` → selects it, toast **Role created.** |
| Delete | **Delete role** (destructive ghost; hidden for system roles) → dialog **Delete the {name} role?** / **{userCount} people will lose the permissions it gives. This can't be undone.** (0 people: **No one has this role.**) / **Delete role** + **Cancel** → toast **Role deleted.** |
| Errors | `ROLE_EXISTS` → under Name **A role with this name already exists.** · `SYSTEM_ROLE` → toast with the API message · `ROLE_NOT_FOUND` → toast **This role was deleted elsewhere.**, refetch, clear the selection · 400 without a code → **That couldn't be saved. Check your changes and try again.** |
| Unsaved switch | Choosing another role while dirty → dialog **Discard changes to {name}?** / **Discard** + **Keep editing**. **Discard** is disabled while the changes are being saved; the dialog then closes and the chosen role opens. Links out of the page and reloading are not guarded. |

After a save or delete: invalidate `qk.admin.roles`, `["admin","users"]` and `qk.permissions` (the admin's own permissions may have changed).

## Data

| Endpoint | Fields |
|---|---|
| `GET /api/admin/roles` | `roles: AdminRole[]`: `id`, `key`, `name`, `isSystem`, `permissionKeys`, `userCount` |
| `GET /api/admin/permissions` | `permissions: [{ key, description }]` |
| `POST /api/admin/roles` | `{ name, permissionKeys }` → `{ role }` 201 |
| `PATCH /api/admin/roles/:id` | partial `{ name?, permissionKeys? }` → `{ role }` |
| `DELETE /api/admin/roles/:id` | 204 |

## States

| State | Behaviour |
|---|---|
| Loading | 3 skeleton list items, editor skeleton |
| No role selected (desktop) | The editor area shows **Select a role to see what it can do.** |
| Error | `SectionError` **We couldn't load roles.** |
| Saving | Button `loading` |

## Done when

1. Vitest:
   - List counts and singulars.
   - `?role` selection.
   - System role: name disabled with the helper and no Delete.
   - Permission groups and descriptions.
   - The `role:manage` warning.
   - Save sends PATCH with `permissionKeys`, and the toast.
   - New role sends POST and selects it.
   - `ROLE_EXISTS` field error.
   - The delete dialog copy with 0 and with n people.
   - The unsaved-switch dialog.
   - `qk.permissions` is invalidated after a save.
2. Playwright (super admin): create "Narrator team" with `book:update:any`, give it to Ada (A5), and Ada sees the Admin link. Delete the role, and Ada's Admin link is gone after a reload.
3. axe is clean.

## Open questions

None.
