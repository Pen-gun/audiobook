# Audiobook Streaming Platform — Design

Date: 2026-12-22
Status: Draft, awaiting approval

## 1. Intent

A streaming service for audiobooks, like Netflix. A listener signs in, browses a catalogue laid out in rows, opens a book, presses play, and carries on from where they stopped on any device. Today the repo has only a standalone Hono API. This project adds a Next.js web app, turns the repo into a monorepo that can later hold a React Native app, and lays the groundwork for paid subscriptions and author uploads without building them yet.

**Why this shape:** web and mobile have to share one API, so the API stays a separate server. The typed Hono RPC client from the reference project (`project-management-inspired-by-jira`) should work across apps, so the code lives in a workspace monorepo.

## 2. Goals, non-goals, anti-goals

### Goals (Phase 1 — MVP)
- A Next.js web app with a light, clean look. Dark mode is available as a toggle.
- Listeners can: sign up or sign in (email + password, Google), verify their email, reset a forgotten password; browse the home rows; search and filter; open a book page; play audio with a player that persists across pages; resume progress; add bookmarks; keep a personal library or wishlist; rate and review books.
- Player extras: playback speed, sleep timer, skip ±15s/30s, keyboard shortcuts.
- Super admin can upload books and chapters (audio + cover to S3), edit and delete any book, import public-domain books from LibriVox, manage users, and manage roles and permissions.
- Permission-based access control in place from day one.
- The data model already supports phases 2 and 3 (access level, owner, status), so those phases need no rewrite.

### Non-goals (deferred; designed for but not built)
- **Phase 2 – Paid:** subscription plans, a payment provider, premium-only books.
- **Phase 3 – Authors:** author self-service uploads, review/approval flow, payouts.
- **Phase 4 – Mobile:** React Native app. It gets an `apps/mobile` slot only.
- Offline downloads, social features, recommendations by ML, multiple profiles per account.

### Anti-goals (would be a failure even if it "works")
- Audio stops or resets when the listener moves to another page.
- Audio files have permanent public URLs. Phase 2 premium content would then leak through shared links.
- Authorization done by checking role names in code (`if role === "admin"`) instead of permissions.
- A super admin who can be locked out or demoted from the UI.
- Web or mobile types that drift from the API because the typed client is lost.

## 3. Constraints and existing state

- **Existing backend (`backend/`):** Hono 4 on `@hono/node-server`, Better Auth (email + password, Prisma adapter), Prisma 7 with the `pg` adapter, PostgreSQL 15, zod 4, `@hono/zod-validator`. Routes are organised by feature (`src/features/<name>/server/route.ts`). There's a response envelope helper (`apiJson`), OpenAPI/Swagger at `/api/docs`, a health check, and Docker plus docker-compose.
- **Existing models:** `Book`, `Chapter`, `Progress` (unique per user+book), `Bookmark`, and the Better Auth `User/Session/Account/Verification`.
- **Existing routes:** `/api/auth`, `/api/books` (list, get), `/api/chapters`, `/api/progress`.
- CORS `TRUSTED_ORIGINS` defaults to `http://localhost:3001`, which is where the web dev server is expected.
- Hosting is **not decided**. Everything must run in Docker and stay provider-neutral. Audio and covers go in S3-compatible storage (AWS S3, Cloudflare R2 and MinIO all work).
- Environment is Windows, where the user works.

## 4. Approaches considered (repo layout)

| | Approach | Trade-off |
|---|---|---|
| **A ✅ chosen** | **Monorepo with pnpm workspaces + Turborepo**: `apps/api`, `apps/web`, `apps/mobile` (later), `packages/shared` | Typed Hono client and shared zod schemas and permission names work across all apps. Cost: move `backend/` → `apps/api`, plus some workspace tooling. |
| B | `backend/` + `web/` side by side, no workspaces | Fastest start, but importing types across folders is fragile and mobile makes it worse. |
| C | Separate repos | Cleanest split, but the typed client is lost and OpenAPI codegen is needed instead. |

The user chose **A**.

Hono inside Next.js, as in the reference project, was ruled out. The user wants the API separate so mobile and web can share it.

## 5. Architecture

```
audiobook/
├─ apps/
│  ├─ api/          # existing backend, moved (Hono + Prisma + Better Auth)
│  ├─ web/          # Next.js 16 App Router
│  └─ mobile/       # Phase 4 (placeholder README only)
├─ packages/
│  ├─ shared/       # zod schemas, permission constants, enums, DTO types
│  └─ tsconfig/     # shared tsconfig bases
├─ docker-compose.yml   # api + web + postgres + minio (local S3)
├─ pnpm-workspace.yaml
└─ turbo.json
```

- **Web → API:** the browser calls the API directly (`NEXT_PUBLIC_API_URL`) with credentials (cookies). It uses `hono/client` typed with `AppType` exported from `apps/api`. Server components that need data before rendering forward the incoming cookie to the API.
- **Domains (decided, leaning):** production runs web and API on **subdomains of one domain** (e.g. `myapp.com` + `api.myapp.com`), so the Better Auth session cookie is first-party to both. Configure Better Auth `advanced.crossSubDomainCookies` (cookie domain from a `COOKIE_DOMAIN` env), `SameSite=Lax`, `Secure` in production, and `TRUSTED_ORIGINS` = the web origin. Locally: web `localhost:3001`, API `localhost:3000` (same site, so cookies work).
- **Fallback, if hosting forces unrelated domains:** proxy `/api/*` through Next.js `rewrites` to the API, so the browser only sees the web origin. Then `NEXT_PUBLIC_API_URL` becomes the web origin's `/api`. Keep the API base URL in one env var and the RPC client in one file (`lib/rpc.ts`) so switching is a config change. Bearer tokens are reserved for mobile (Better Auth Expo plugin, phase 4).
- **Auth on web:** the Better Auth React client (`better-auth/react`) points at the API's `/api/auth`.
- **Audio delivery:** the API stores S3 object **keys**, never public URLs. `GET /api/chapters/:id/stream` checks access (see §7) and returns a short-lived presigned GET URL (~1h). The player requests a new one when it expires.
- **Uploads:** the admin UI asks the API for a presigned PUT URL, uploads straight to S3 from the browser, then confirms with the API. Chapter duration is read in the browser from the audio metadata and sent along with the confirmation; the server validates it.

### Web app structure (feature-based, following the reference project)

```
apps/web/
├─ app/
│  ├─ (auth)/sign-in, sign-up, verify-email, forgot-password, reset-password
│  ├─ (main)/            # layout contains <PlayerBar/> — persists across pages
│  │  ├─ page.tsx               # home rows
│  │  ├─ browse/                # search + filters
│  │  ├─ books/[bookId]/        # book detail, chapters, reviews
│  │  └─ library/               # my library: saved / in progress / finished
│  └─ (admin)/admin/            # guarded by permissions
│     ├─ books/, books/new, books/[bookId]/edit
│     ├─ imports/               # LibriVox
│     ├─ users/
│     └─ roles/
├─ components/ui/        # shadcn/ui
├─ features/
│  ├─ auth/        {api, components, hooks}
│  ├─ books/       {api, components, hooks}
│  ├─ chapters/
│  ├─ player/      {components, hooks, store}   # global audio player
│  ├─ progress/
│  ├─ bookmarks/
│  ├─ library/
│  ├─ reviews/
│  ├─ search/
│  ├─ genres/
│  ├─ uploads/
│  ├─ imports/
│  └─ access-control/  {components: <Can/>, hooks: usePermissions}
├─ lib/  (rpc client, auth client, query client, utils)
└─ hooks/
```

Each feature works like the reference: `api/use-*.ts` holds TanStack Query hooks around `client.api.*`, `components/` holds the UI, and `hooks/` holds local UI state (modals, filters via `nuqs`).

### API structure (existing, extended)

```
apps/api/src/features/<feature>/
├─ server/route.ts   # Hono routes
├─ service.ts        # DB/business logic (keeps routes thin)
└─ schema.ts         # re-exports or extends zod from packages/shared
```
New features: `genres`, `library`, `reviews`, `bookmarks` (if not split out yet), `uploads`, `imports`, `users`, `roles`, `access-control` (middleware + permission resolver).

## 6. Tech stack

| Area | Choice |
|---|---|
| Monorepo | pnpm workspaces, Turborepo |
| API | Hono, `@hono/node-server`, `@hono/zod-validator`, zod 4, Prisma 7 + pg, Better Auth (existing) |
| Web | Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, shadcn/ui, TanStack Query, React Hook Form + zod, `nuqs` (URL filter state), `sonner` (toasts), `next-themes`, `lucide-react` |
| Player state | Zustand (one global store; a single `<audio>` element lives in the `(main)` layout) |
| Storage | S3-compatible via `@aws-sdk/client-s3` + `s3-request-presigner`; MinIO in local docker-compose |
| Email | Resend (verification + password reset), through Better Auth hooks |
| OAuth | Google, through Better Auth social provider |
| Search | PostgreSQL full-text search (`tsvector` on title/author/narrator/description) + trigram index for fuzzy matching. No external search service in phase 1. |
| Testing | Vitest (API services + shared), Playwright (critical web flows) |
| Docs | Existing OpenAPI/Swagger at `/api/docs` |

## 7. Access control (permission-based)

**Model**
```
User ──< UserRole >── Role ──< RolePermission >── Permission
User.isSuperAdmin  → bypasses every check
```
- `Permission.key` follows `resource:action[:scope]`, e.g. `book:read`, `book:create`, `book:update:own`, `book:update:any`, `book:delete:any`, `book:publish`, `book:import`, `review:delete:any`, `user:read`, `user:ban`, `role:manage`.
- Permission keys are **constants in `packages/shared`**. A seed script inserts any that are missing. Roles and their assignments live in the DB, and super admin edits them from `/admin/roles`.
- **Seed roles:** `Listener` (given automatically at sign-up), `Moderator` (review moderation, approving books), `Author` (seeded but **not assigned** in phase 1).
- **Super admin:** `isSuperAdmin = true`, set only by a seed/CLI script from the `SUPER_ADMIN_EMAIL` env var. The UI cannot change this flag, and no route can remove it.
- Users can hold several roles. Their effective permissions are the union of those roles.
- **System roles (Claude's call):** `Role.isSystem Boolean`. `Listener` is a system role: its permissions can be edited, but it cannot be deleted or renamed, because the sign-up hook assigns it by key.
- **Baseline actions are not permission-gated (Claude's call):** a signed-in, verified, not-banned user can always stream (subject to `canListen`), save progress, manage their own bookmarks and library, and create/edit/delete their own review. Permissions gate only actions on *other people's* or *catalogue* data (publishing, editing books, moderating reviews, managing users and roles). Editing roles can therefore never lock out ordinary listeners. "Every write route checks permissions" in §11 means every write route checks either ownership-by-session or a permission.

**Enforcement**
- API: `requirePermission("book:create")` Hono middleware. For `:own` vs `:any`, the route uses a helper `canOnResource(session, "book:update", book.ownerId)`: it passes if the user is super admin, holds `book:update:any`, or holds `book:update:own` and owns the book.
- Permissions are resolved once per request and cached on the context.
- `GET /api/me/permissions` returns the effective permission list. On the web, `usePermissions()` + `<Can permission="…">` only hide and show UI. The API is the real security check.

**Access gate (phase 2 seam):** a single function, `canListen(user, book)`, decides whether a chapter can be streamed. In phase 1 it returns true if `book.status === "published"`, `accessLevel === "free"`, and the user is signed in. Phase 2 adds `|| hasActiveSubscription(user)` for premium books.

## 8. Data model changes

Existing models are kept. Changes:

- **User:** `isSuperAdmin Boolean @default(false)`, `bannedAt DateTime?`, plus relations to roles, library, reviews.
- **Book:**
  - `author String` → keep as a display string for now (`authorName`). Phase 3 adds an optional `authorProfileId`.
  - add `narrator String?`, `language String @default("en")`, `publishedYear Int?`, `totalDurationSec Int` (sum of chapters), `slug String @unique`
  - add `ownerId String` → User (the super admin for admin uploads and imports)
  - add `source enum BookSource { UPLOAD, LIBRIVOX }`, `sourceExternalId String?` (LibriVox id, unique together with source)
  - add `status enum BookStatus { DRAFT, PENDING, PUBLISHED, ARCHIVED }`
  - add `accessLevel enum AccessLevel { FREE, PREMIUM } @default(FREE)`
  - `coverImageUrl` → `coverKey String?` (S3 key; LibriVox covers may be copied into S3 on import)
  - `updatedAt`, `searchVector` (generated tsvector column, raw SQL migration)
- **Chapter:** `audioUrl` → `audioKey String` (S3 key) **or** `externalAudioUrl String?` for LibriVox chapters that aren't copied. Plus `@@unique([bookId, order])`.
- **Genre** (`id, name, slug`) + **BookGenre** (many-to-many).
- **Progress:** add a relation to `Chapter`, `completedAt DateTime?` (for the "Finished" shelf).
- **LibraryItem:** `userId, bookId, addedAt`, unique (userId, bookId). "In progress" and "Finished" shelves come from `Progress`, so they aren't stored here.
- **Review:** `userId, bookId, rating Int (1–5), body String?, createdAt, updatedAt`, unique (userId, bookId). Book keeps `ratingAvg Float`, `ratingCount Int`, updated in the same transaction as review writes.
- **Role, Permission, RolePermission, UserRole** as in §7.
- **ImportJob:** `id, source, externalId, status (QUEUED/RUNNING/DONE/FAILED), error?, bookId?, createdById, createdAt`.

**Existing data (Claude's call):** the repo has only the `init` migration and seed data, so the dev database is **reset and re-seeded**. No in-place data-conversion migration. The seed creates the super admin (from `SUPER_ADMIN_EMAIL`) first, then sample books owned by them. Existing routes may change shape freely, since no deployed client depends on them.

**Deletion (Claude's call):** `Book.status = ARCHIVED` is the normal "delete". It hides the book from the catalogue and search but keeps users' progress, bookmarks, reviews and library entries (these screens show "No longer available"). **Permanent delete** is super-admin-only, allowed only on archived books, cascades the DB rows, and removes the book's S3 objects (cover + chapter audio) in the same request, logging failures rather than blocking.

## 9. Feature behaviour (Phase 1)

### Listener
- **Home:** "Continue listening" (from Progress, not completed, newest first), "New releases", one row per genre with ≥1 published book, "Top rated" (with a minimum review count). Rows scroll sideways.
- **Browse/search:** a text query plus filters: genre, language, length (<3h, 3–10h, >10h), sort (relevance, newest, top rated). Filter state lives in the URL (`nuqs`). Results are paginated with a cursor and load more on scroll.
- **Book page:** cover, title, author, narrator, duration, genres, rating, description, "Play" / "Resume from Ch. X 12:04", "Add to library", chapter list with durations, bookmarks for this book, reviews (list + your own review form).
- **Player bar (global):** play/pause, skip −15/+30s, previous/next chapter, seek bar, speed 0.75–2.0×, sleep timer (15/30/45/60 min, end of chapter), volume. Keyboard: Space, ←/→, Shift+←/→ for chapters, `[`/`]` for speed. Media Session API so OS media keys and the lock screen work. Progress is saved every 15s while playing, plus on pause, seek, chapter change and `pagehide` (`sendBeacon`). Speed is stored per user in localStorage.
- **Bookmarks:** "Add bookmark" in the player saves the current position with an optional note. Tapping a bookmark jumps to it.
- **Library:** tabs for Saved / In progress / Finished.
- **Reviews:** one per user per book, editable and deletable by its author. Moderators can delete any.

### Auth
- Email + password with **required email verification** before streaming. Unverified users can still browse, but `canListen` also requires `emailVerified`.
- Google sign-in (counts as verified).
- Forgot or reset password by email.
- New users get the `Listener` role in a Better Auth `user.create` hook.

### Super admin / admin
- **Books:** a table with search and status filter. Create/edit form (metadata, genres, cover upload, status, access level). Chapter manager: upload several audio files at once, drag to reorder, edit titles.
- **LibriVox import:** search the LibriVox API by title or author, preview, then "Import". This creates an `ImportJob`, and a background job fetches metadata and chapter list and creates the Book as DRAFT. By default it uses the LibriVox audio URLs as `externalAudioUrl` (no copying). An optional "copy to storage" flag copies the files into S3. Admin reviews, then publishes.
- **Users:** list and search, view roles, assign or remove roles, ban or unban (banned users' sessions are revoked).
- **Roles:** create, rename, delete roles. Tick permissions for each role.

## 10. Phase seams (designed, not built)

- **Phase 2 — Paid:** add `Plan`, `Subscription` (provider ids, status, currentPeriodEnd), webhook route, `hasActiveSubscription()`, `accessLevel = PREMIUM` books show a lock + "Subscribe" CTA. Only `canListen` and the book page CTA change in existing code. Provider is expected to be Stripe, decided in phase 2.
- **Phase 3 — Authors:** assign the `Author` role (`book:create`, `book:update:own`, `book:delete:own`, `chapter:*:own`). Author-created books start as `PENDING`, and Moderators with `book:publish` approve them. Admin pages are reused, with lists scoped to `ownerId` for users without `:any`. Payouts are designed in phase 3.
- **Phase 4 — Mobile:** `apps/mobile` (Expo) uses the same `AppType` client + `packages/shared`. Better Auth Expo plugin. Background audio and offline downloads are designed then.

## 11. Non-functional

- **Security:** presigned URLs expire. Every write route checks permissions. zod validates all input. Reviews and auth endpoints are rate-limited. CSRF check stays on in production (already the case in `auth.ts`).
- **Performance:** cursor pagination; indexes on `Book(status, createdAt)`, `BookGenre(genreId)`, `Progress(userId, updatedAt)`, GIN on `searchVector`, trigram on title. Covers served via Next `<Image>`, from presigned or public-read cover URLs (covers can be public; audio cannot).
- **Errors:** keep the existing `apiJson` envelope. Web hooks throw on `!ok` with the envelope's `message` and show a toast.
- **Observability:** existing logger + health check. Add `/api/ready` (DB check).
- **Local dev:** `docker compose up` runs postgres + minio + api + web. `pnpm dev` runs api and web through turbo with hot reload.

## 12. Testing

- **API (Vitest):** permission resolver (super admin bypass, own vs any, multiple roles), `canListen`, review rating aggregation, progress upsert, LibriVox mapper (against recorded fixtures).
- **Web (Playwright):** sign up → verify (mocked email) → play → reload → resume; search + filter; admin uploads a book and publishes; non-admin cannot reach `/admin`.
- Typecheck across the workspace in CI (`turbo typecheck`).

## 13. Decided by the user

- Product: Netflix-style audiobook streaming.
- Separate API server shared by web now and mobile later.
- Monorepo (approach A).
- Content sources: super admin uploads, free public-domain imports (super admin manages), authors (phase 3).
- Permission-based access, with super admin above everything.
- All books free for now. Paid subscriptions planned (phase 2).
- MVP listener features: search & filters, library/wishlist, ratings & reviews, player extras.
- Sign-in: email + password, Google, email verification, password reset.
- Look: light & clean (dark toggle available).
- Hosting: not decided, so stay Docker and provider-neutral.
- Domains: web and API on subdomains of one domain (user leaning "1, I think"). Next.js proxy kept as the documented fallback.

## 14. Calls made by Claude (please check)

- Global persistent player bar with a single `<audio>` element + Zustand store.
- Audio stored as S3 keys and served through short-lived presigned URLs. MinIO for local dev.
- Author books go through PENDING → approval (phase 3). Admin uploads and imports are published directly by the admin after review.
- LibriVox imports link to LibriVox audio by default; copying to S3 is optional.
- Email verification is required to **listen**, not to browse.
- Postgres full-text search instead of an external search engine.
- Resend for email; Vitest + Playwright for tests; `nuqs` for URL filters.
- Seed roles: Listener, Moderator, Author (Author unassigned until phase 3).
- Super admin set only through env + seed script, never through the UI.
- Dev DB reset + re-seed instead of a data-conversion migration.
- `Listener` is a protected system role. Baseline listener actions need sign-in, not permissions.
- "Delete" = archive. Permanent delete is super-admin-only, on archived books, and cleans up S3.

## 15. Left to the builder

- Exact component breakdown inside each feature folder.
- shadcn component choice and exact visual styling inside "light & clean".
- Exact cache keys and invalidation per query.
- Background job mechanism for imports (in-process queue is fine for phase 1).
- Migration order and splitting.
