# S4 Navbar

**Piece id:** S4 · **Needs:** S3 · **Used by:** every `(main)` page
**Read with:** [Design system](../2026-12-24-design-system.md) §4 (64px chrome), §8.1, §8.2, §11 · [S2](s2-api-auth.md) (`useMe`, `usePermissions`, `authClient`, `refreshAuthState`) · [S3](s3-layout.md) (stub to replace: `components/navbar/navbar.tsx`, export `Navbar`, no props)

## Purpose and audience

The navbar is the one header across the listener app. It gets people to Home, Browse and their Library, lets them search from anywhere, and holds sign-in or the account menu. It stays short and quiet: no more than three nav links and one height of 64px (research: avoid Audible's 20+ links and Libro.fm's two-tier header).

| Audience | Sees |
|---|---|
| Signed out | Wordmark, Home, Browse, search, theme toggle, **Sign in**, **Sign up** |
| Listener | Wordmark, Home, Browse, Library, search, theme toggle, account menu |
| Admin-capable user | As listener, plus **Admin** in the account menu |

## Wireframes

**Desktop (≥ lg, 1280 shown)**
```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Earmark    Home   Browse   Library      [🔍 Search by title, author or narrator] ◐  (PL)▾ │
│            ▔▔▔▔                                                                   │
└──────────────────────────────────────────────────────────────────────────────────┘
  64px tall · container 1280 · active link has 2px --primary underline
  signed out: … [🔍 search] ◐  Sign in  [Sign up]
```

**Tablet (md–lg):** the same, with the search input narrowed to 240px.

**Phone (< md)**
```
┌──────────────────────────────────────────┐
│ ☰  Earmark                      🔍  (PL) │   signed out: ☰ Earmark  🔍  [Sign in]
└──────────────────────────────────────────┘
☰ opens a bottom Sheet:
┌──────────────────────────────────────────┐
│ Home                                     │  48px rows, body text
│ Browse                                   │
│ Library             (signed in only)     │
│ ──────────────────────────────────────── │
│ Theme      [Light] [Dark] [System]       │  segmented control
│ ──────────────────────────────────────── │
│ Sign up free  (primary, full width)      │  signed out only
└──────────────────────────────────────────┘
```

**Account menu** (DropdownMenu, aligned to the right edge)
```
┌───────────────────────────┐
│ Paras Limbu               │  small, 500
│ paras@example.com         │  caption, muted
├───────────────────────────┤
│ Your library              │
│ Admin                     │  only if admin-capable
├───────────────────────────┤
│ Sign out                  │
└───────────────────────────┘
```

## Components and copy

| Element | Detail |
|---|---|
| Wordmark | Text **Earmark**, Newsreader 500, 22px, links to `/`, `aria-label="Earmark home"`. |
| Nav links | **Home** `/` · **Browse** `/browse` · **Library** `/library` (signed in only). `small` 500, ghost style. Active (pathname match; `/` exact, the others by prefix) → `aria-current="page"` and a 2px `--primary` underline 20px below the text. |
| Search (≥ md) | Input with a leading `Search` icon, placeholder **Search by title, author or narrator**, `aria-label="Search"`, width 320px (240 at md–lg). Submit (Enter) → `router.push("/browse?q=" + encodeURIComponent(value.trim()))`. An empty value goes to `/browse`. **Hidden on `/browse`**, which has its own field. |
| Search (phone) | Icon button `aria-label="Search"` → `/browse?focus=search`. |
| Theme | `<ThemeToggle/>` from S1 (≥ md). On phone it is a segmented control inside the menu sheet. |
| Signed out | **Sign in** (ghost, sm) → `/sign-in?returnTo={current}`. **Sign up** (primary, sm) → `/sign-up?returnTo={current}`. On phone only **Sign in** shows in the bar, and **Sign up free** is in the sheet. |
| Account button | Avatar 32px: `user.image` or initials (up to 2 letters of `user.name`) on `--muted`. `aria-label="Account menu"`. |
| Menu items | **Your library** → `/library`. **Admin** → `/admin` (redirects to the first allowed section), shown when `canAny(...ADMIN_PERMISSIONS)`. **Sign out** → `authClient.signOut()` → `refreshAuthState(qc)` → `router.push("/")`. |
| Phone menu button | `aria-label="Menu"`, `Menu` icon. |

`ADMIN_PERMISSIONS = ["book:create","book:update:own","book:update:any","book:publish","book:import","genre:manage","user:read","role:manage"]` lives in `features/access-control/admin-permissions.ts`. S7 uses the same constant for its guard.

**Scroll behaviour:** `sticky top-0 z-40`, background `--background`. A 1px `--border` bottom rule appears only after the page has scrolled more than 8px.

## Data

| Endpoint | Fields | Via |
|---|---|---|
| `GET /api/me` | `user.name`, `user.email`, `user.image` | `useMe` |
| `GET /api/me/permissions` | `isSuperAdmin`, `permissions` | `usePermissions` |
| `POST /api/auth/sign-out` | — | `authClient.signOut()` |

## States

| State | Behaviour |
|---|---|
| Loading (`useMe` pending) | The right-hand area shows one 32px round `--muted` skeleton where the account button or sign-in buttons go. The links render immediately, except Library, which appears once `me` is known. |
| Signed out | As in the wireframe. |
| Error (`useMe` error other than 401) | Treat as signed out. Don't show an error in the navbar. |
| Sign-out success | Navigate home. No toast. |
| Sign-out failure | Toast with the error message from S2's mutation handling. |

## Done when

1. Vitest:
   - Signed out shows Sign in and Sign up, and no Library.
   - A listener sees Library and the account menu without Admin.
   - A user with `book:publish` sees Admin.
   - The active link has `aria-current="page"` on `/browse/anything`.
   - Search submit pushes `/browse?q=moby%20dick`.
   - Search is hidden on `/browse`.
2. Playwright:
   - Signing out from the menu lands on `/` with Sign in visible.
   - At 390px, the menu sheet opens, shows the links, and closes on `Esc`.
3. axe is clean with the menu and the sheet open. Keyboard: Tab reaches every link, Enter opens the menu, arrow keys move through items.
4. At 320px there is no horizontal scroll, and the wordmark and the buttons don't overlap.

## Open questions

None.
