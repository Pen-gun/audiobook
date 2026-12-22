# Plan 1 — Monorepo + API Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the repo into a pnpm/Turborepo monorepo and turn the existing Hono backend into the complete phase-1 API (catalogue, streaming, progress, bookmarks, library, reviews, admin books/chapters/uploads, users, roles, LibriVox import) behind a permission system.

**Architecture:** `apps/api` is the moved `backend/`. The app is split into `src/app.ts` (Hono app + `AppType`, testable through `app.request`) and `src/index.ts` (Node server). Pure, shared logic (permission keys, `hasPermission`, `canOnResource`, zod schemas, DTO types) lives in `packages/shared`, compiled to `dist/`. Each API feature keeps `server/route.ts` (thin), `service.ts` (Prisma logic), `schema.ts`.

**Tech Stack:** pnpm 11, Turborepo, Node 22, Hono 4, Prisma 7 + `@prisma/adapter-pg`, PostgreSQL 15 (+ `pg_trgm`), Better Auth 1.3, zod 4, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, MinIO (local), Resend, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-audiobook-platform-design.md` · **Roadmap:** `docs/superpowers/plans/2026-12-22-roadmap.md`

## Global Constraints

- Keep the existing response envelope: every route responds through `apiJson(c, body, status)` (`#src/lib/apiHelper/api-response`). Errors are `{ error: string, code?: string }`.
- API path aliases are **package `imports`**, not tsconfig `paths`: `"#src/*": "./src/*.ts"`, `"#generated/*": "./generated/*.ts"`. (`@/` would clash with the web app's `@/` when web typechecks `AppType`.)
- Code checks permissions, never role names. The super admin (`User.isSuperAdmin`) passes every check.
- Baseline listener actions (stream, progress, bookmarks, library, own review) need only an authenticated, non-banned session, never a permission. Streaming additionally needs `emailVerified`.
- Audio is stored as S3 keys; it never has a permanent public URL. Stream URLs are presigned GET, expiry **3600 s**. Covers live under the `covers/` prefix and are served from `S3_PUBLIC_BASE_URL`.
- Public catalogue endpoints return only `status = PUBLISHED` books.
- "Delete" = set `ARCHIVED`. Permanent delete is super-admin-only, only for `ARCHIVED` books, and removes S3 objects.
- `Listener` role has `isSystem = true`: it cannot be deleted or renamed, but its permissions can be edited.
- The super admin is created only by the seed script from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`, and no route can set or clear `isSuperAdmin`.
- Pagination: opaque `cursor` (base64url JSON `{ "o": offset }`), `limit` default **24**, max **50**, response `{ items, nextCursor: string | null }`.
- Dev DB is reset (no data-conversion migration). The old `init` migration is replaced.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Search input with operators/punctuation** (`C++`, `"harbor`, `a & b`, empty string): must not 500; use `websearch_to_tsquery`, and treat a blank `q` as no query. → Task 8 test `search with special characters returns 200`.
2. **Progress for a chapter from another book, or a position past the chapter's end:** 400 for a foreign chapter; the position is clamped to `durationSec`. → Task 9 tests.
3. **Reordering chapters hits the `(bookId, order)` unique constraint mid-update:** the reorder must succeed atomically (two-phase: shift to negative, then assign). → Task 11 test `reorder reverses chapters`.
4. **A super admin or a user acting on themselves:** banning yourself or a super admin returns 403; giving yourself roles is allowed only with `role:manage`. → Task 12 tests.
5. **Old progress or bookmarks pointing at a book that was later archived:** stream returns 404 `BOOK_UNAVAILABLE`, while progress/library lists still return the item with `available: false` instead of dropping it or crashing. → Task 9 + Task 10 tests.

---

## File Structure

```
pnpm-workspace.yaml · turbo.json · package.json (root) · .npmrc · docker-compose.yml (moved/updated)
packages/tsconfig/{base.json, package.json}
packages/shared/
  package.json · tsconfig.json · vitest.config.ts
  src/index.ts
  src/access/permissions.ts      PERMISSIONS, PermissionKey, SEED_ROLES
  src/access/check.ts            PermissionContext, hasPermission, canOnResource
  src/enums.ts                   BookStatus, AccessLevel, BookSource, ImportStatus
  src/pagination.ts              encodeCursor, decodeCursor, paginationQuery
  src/schemas/*.ts               books, chapters, progress, bookmarks, library, reviews, admin, uploads, imports
  src/dto.ts                     BookCard, BookDetail, ChapterPublic, ...
  test/*.test.ts
apps/api/                         (git mv backend → apps/api)
  package.json (name @audiobook/api, "imports") · vitest.config.ts · .env.test
  src/app.ts (new) · src/index.ts (server only)
  src/lib/storage.ts · src/lib/email.ts · src/lib/slug.ts · src/lib/rate-limit.ts
  src/lib/authHelper/{auth.ts, auth-middleware.ts}
  src/features/access-control/{service.ts, middleware.ts, can-listen.ts, server/route.ts}   (/api/me)
  src/features/{books,genres,home,chapters,progress,bookmarks,library,reviews}/...
  src/features/admin-books/{service.ts, chapters.service.ts, server/route.ts}
  src/features/uploads/{service.ts, server/route.ts}
  src/features/admin-users/... · src/features/admin-roles/... · src/features/imports/{librivox.ts, mapper.ts, queue.ts, service.ts, server/route.ts}
  prisma/schema.prisma · prisma/migrations/<new init>/ · prisma/seed.ts · prisma/seed/access-control.ts
  test/global-setup.ts · test/helpers/{db.ts, factories.ts, request.ts} · test/fixtures/librivox-*.json
  test/**/*.test.ts
```

---

### Task 1: Monorepo conversion

**Files:**
- Move: `backend/` → `apps/api/` (`git mv`), `docker-compose.yml` stays at root
- Create: `pnpm-workspace.yaml`, `turbo.json`, root `package.json`, `.npmrc`, `packages/tsconfig/base.json`, `packages/tsconfig/package.json`, `apps/api/src/app.ts`, `apps/api/vitest.config.ts`, `apps/api/test/health.test.ts`, `apps/api/test/helpers/request.ts`
- Modify: `apps/api/package.json`, `apps/api/tsconfig.json`, every `@/` and `@generated/` import in `apps/api/src` + `prisma/seed.ts`, `apps/api/src/index.ts`, `apps/api/Dockerfile`, `docker-compose.yml`, `.gitignore`, `README.md`
- Delete: `apps/api/package-lock.json`

**Interfaces:**
- Produces: `app` (default export) and `type AppType` from `apps/api/src/app.ts`; `request(path: string, init?: { method?: string; json?: unknown; cookie?: string }): Promise<{ status: number; body: any; headers: Headers }>` in `apps/api/test/helpers/request.ts`; root scripts `pnpm dev | build | typecheck | test`.

- [ ] **Step 1:** `git mv backend apps/api`. Create `pnpm-workspace.yaml` (`packages: ["apps/*", "packages/*"]`), root `package.json` (`private`, `packageManager: "pnpm@11.9.0"`, scripts `dev/build/typecheck/test/lint` → `turbo run <x>`), `turbo.json` (tasks: `build` dependsOn `^build` outputs `dist/**`; `typecheck` and `test` dependsOn `^build`; `dev` persistent, no cache). Create `packages/tsconfig/base.json` from the current api `compilerOptions` minus `paths`/`rootDir`/`outDir`.
- [ ] **Step 2:** In `apps/api/package.json`: name `@audiobook/api`, add `"imports": { "#src/*": "./src/*.ts", "#generated/*": "./generated/*.ts" }`, add devDeps `vitest`, add script `"test": "vitest run"`. Remove `paths` from `apps/api/tsconfig.json` (extend `@audiobook/tsconfig/base.json`). Replace imports: `@/x` → `#src/x`, `@generated/x` → `#generated/x`. Delete `package-lock.json`, run `pnpm install` at root.
- [ ] **Step 3: Write the failing test** `apps/api/test/health.test.ts`:

```ts
import { request } from "./helpers/request";
it("GET /api/health returns ok", async () => {
  const res = await request("/api/health");
  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ status: "ok", service: "audiobook-backend" });
});
```
- [ ] **Step 4:** Run `pnpm --filter @audiobook/api test`. Expected: FAIL (`./helpers/request` / `#src/app` missing).
- [ ] **Step 5:** Split `src/index.ts`: move everything up to and including `export type AppType` into `src/app.ts` (default-export `app`). `index.ts` keeps `import "#src/lib/env"`, `serve(...)` and the shutdown handlers. Write `test/helpers/request.ts` around `app.request` (sets `Content-Type: application/json` and `Origin: http://localhost:3001` when `json` is given, sets `Cookie` when given, parses JSON body). `vitest.config.ts`: `environment: "node"`, `fileParallelism: false`, `testTimeout: 20000`.
- [ ] **Step 6:** Run `pnpm --filter @audiobook/api test`, then `pnpm typecheck` at root. Expected: both PASS.
- [ ] **Step 7:** Docker: change compose `backend.build` to `context: .`, `dockerfile: apps/api/Dockerfile`, `env_file: ./apps/api/.env`. Rewrite the Dockerfile with `turbo prune @audiobook/api --docker` (stage `pruner`), `pnpm install --frozen-lockfile` on `out/json`, copy `out/full`, `prisma generate`, `pnpm turbo build --filter=@audiobook/api`. Run `docker compose build backend`. Expected: build succeeds.
- [ ] **Step 8:** Update README paths (`backend/` → `apps/api/`, `npm` → `pnpm`). Commit: `chore: convert repo to pnpm + turborepo monorepo`.

---

### Task 2: `packages/shared` — permissions, access checks, enums, pagination

**Files:**
- Create: `packages/shared/{package.json, tsconfig.json, vitest.config.ts}`, `src/index.ts`, `src/access/permissions.ts`, `src/access/check.ts`, `src/enums.ts`, `src/pagination.ts`, `test/access.test.ts`, `test/pagination.test.ts`
- Modify: `apps/api/package.json` (dep `"@audiobook/shared": "workspace:*"`)

**Interfaces:**
- Produces (all exported from `@audiobook/shared`):
  - `PERMISSIONS` = `as const` tuple, exactly: `book:create`, `book:update:own`, `book:update:any`, `book:delete:own`, `book:delete:any`, `book:publish`, `book:import`, `genre:manage`, `review:delete:any`, `user:read`, `user:ban`, `role:manage`. `type PermissionKey = (typeof PERMISSIONS)[number]`.
  - `PERMISSION_DESCRIPTIONS: Record<PermissionKey, string>` (one-line human text, shown in the roles UI).
  - `SEED_ROLES: ReadonlyArray<{ key: "listener" | "moderator" | "author"; name: string; isSystem: boolean; permissions: PermissionKey[] }>` with Listener `[]` + `isSystem: true`; Moderator `["book:publish", "review:delete:any", "user:read"]`; Author `["book:create", "book:update:own", "book:delete:own"]`.
  - `type PermissionContext = { userId: string; isSuperAdmin: boolean; permissions: ReadonlySet<PermissionKey> }`
  - `hasPermission(ctx: PermissionContext, key: PermissionKey): boolean`
  - `canOnResource(ctx: PermissionContext, action: "book:update" | "book:delete", ownerId: string): boolean`
  - `hasAnyPermission(ctx, keys: PermissionKey[]): boolean`
  - `BookStatus = ["DRAFT","PENDING","PUBLISHED","ARCHIVED"] as const` (+ zod enum `bookStatusSchema`), likewise `AccessLevel ["FREE","PREMIUM"]`, `BookSource ["UPLOAD","LIBRIVOX"]`, `ImportStatus ["QUEUED","RUNNING","DONE","FAILED"]`.
  - `encodeCursor(offset: number): string`, `decodeCursor(cursor: string | undefined): number` (invalid/absent → 0), `paginationQuery` zod object `{ cursor?: string; limit: number (coerce, 1..50, default 24) }`.

- [ ] **Step 1:** Scaffold the package: name `@audiobook/shared`, `type: module`, `exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } }`, scripts `build: tsc -p tsconfig.json`, `dev: tsc -w`, `test: vitest run`, `typecheck: tsc --noEmit`; dep `zod`.
- [ ] **Step 2: Write failing tests** `test/access.test.ts`:

```ts
const ctx = (perms: PermissionKey[], isSuperAdmin = false) =>
  ({ userId: "u1", isSuperAdmin, permissions: new Set(perms) });
it("super admin passes everything", () => {
  expect(hasPermission(ctx([], true), "role:manage")).toBe(true);
  expect(canOnResource(ctx([], true), "book:update", "other")).toBe(true);
});
it("own scope only matches owner", () => {
  expect(canOnResource(ctx(["book:update:own"]), "book:update", "u1")).toBe(true);
  expect(canOnResource(ctx(["book:update:own"]), "book:update", "u2")).toBe(false);
});
it("any scope matches everyone", () => {
  expect(canOnResource(ctx(["book:update:any"]), "book:update", "u2")).toBe(true);
});
it("no permission denies", () => {
  expect(hasPermission(ctx([]), "book:create")).toBe(false);
  expect(canOnResource(ctx(["book:delete:own"]), "book:update", "u1")).toBe(false);
});
it("permission keys are unique and match resource:action[:scope]", () => {
  expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  for (const k of PERMISSIONS) expect(k).toMatch(/^[a-z]+:[a-z]+(:(own|any))?$/);
});
it("listener seed role is system and every seed permission exists", () => { /* assert SEED_ROLES */ });
```
`test/pagination.test.ts`: `decodeCursor(encodeCursor(48)) === 48`; `decodeCursor("garbage") === 0`; `decodeCursor(undefined) === 0`; `paginationQuery.parse({ limit: "100" })` throws; `paginationQuery.parse({}).limit === 24`.
- [ ] **Step 3:** Run `pnpm --filter @audiobook/shared test`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement the listed exports.
- [ ] **Step 5:** Run `pnpm --filter @audiobook/shared test && pnpm build --filter @audiobook/shared`. Expected: PASS, `dist/index.d.ts` exists.
- [ ] **Step 6:** Commit: `feat(shared): add permission keys, access checks, enums, pagination`.

---

### Task 3: New Prisma schema, test database, seed

**Files:**
- Modify: `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts`, `apps/api/.env.example`, `apps/api/src/lib/env.ts`, `docker-compose.yml`
- Delete: `apps/api/prisma/migrations/20260707183008_init/`
- Create: `apps/api/prisma/migrations/<timestamp>_init/migration.sql` (generated + hand-appended SQL), `apps/api/prisma/seed/access-control.ts`, `apps/api/.env.test`, `apps/api/test/global-setup.ts`, `apps/api/test/helpers/db.ts`, `apps/api/test/seed.test.ts`

**Interfaces:**
- Consumes: `PERMISSIONS`, `SEED_ROLES` (Task 2).
- Produces:
  - Prisma models per spec §8: `User` (+ `isSuperAdmin Boolean @default(false)`, `bannedAt DateTime?`), `Book` (`slug @unique`, `authorName`, `narrator?`, `description?`, `language @default("en")`, `publishedYear?`, `coverKey?`, `totalDurationSec Int @default(0)`, `ownerId`, `source BookSource @default(UPLOAD)`, `sourceExternalId?`, `status BookStatus @default(DRAFT)`, `accessLevel AccessLevel @default(FREE)`, `ratingAvg Float @default(0)`, `ratingCount Int @default(0)`, `searchVector Unsupported("tsvector")?`, `createdAt`, `updatedAt`, `@@unique([source, sourceExternalId])`, `@@index([status, createdAt])`), `Chapter` (`audioKey?`, `externalAudioUrl?`, `durationSec`, `order`, `@@unique([bookId, order])`), `Genre` (`name @unique`, `slug @unique`), `BookGenre` (composite PK), `Progress` (+ `chapter` relation, `completedAt?`, `@@index([userId, updatedAt])`), `Bookmark`, `LibraryItem` (`@@unique([userId, bookId])`), `Review` (`rating Int`, `body String?`, `@@unique([userId, bookId])`), `Role` (`key @unique`, `name @unique`, `isSystem`), `Permission` (`key @unique`, `description`), `RolePermission`, `UserRole` (composite PKs), `ImportJob` (`source`, `externalId`, `status ImportStatus`, `copyToStorage Boolean`, `error?`, `bookId?`, `createdById`, timestamps).
  - Appended SQL: `CREATE EXTENSION IF NOT EXISTS pg_trgm;`, `searchVector` as `GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce(title,'')),'A') || setweight(to_tsvector('simple', coalesce("authorName",'') || ' ' || coalesce(narrator,'')),'B') || setweight(to_tsvector('simple', coalesce(description,'')),'C')) STORED`, a GIN index on it, and a GIN `gin_trgm_ops` index on `title`.
  - `seedAccessControl(prisma): Promise<void>` (upserts every `PERMISSIONS` key and every `SEED_ROLES` role with its permissions; idempotent).
  - Test helpers: `resetDb(): Promise<void>` (TRUNCATE every table except `_prisma_migrations` with `RESTART IDENTITY CASCADE`, then `seedAccessControl`).
  - New env: `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` (seed only), `WEB_URL`, `EMAIL_FROM`, `RESEND_API_KEY?`, `GOOGLE_CLIENT_ID?`, `GOOGLE_CLIENT_SECRET?`, `COOKIE_DOMAIN?`, `S3_ENDPOINT?`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `S3_PUBLIC_BASE_URL`. `env.ts` requires `WEB_URL`, `S3_*` (except the endpoint) in addition to the existing three.

- [ ] **Step 1:** Rewrite `schema.prisma`. Delete the old migration folder. Run `pnpm --filter @audiobook/api exec prisma migrate dev --create-only --name init`, append the SQL above to the generated `migration.sql`, then `prisma migrate reset --force`. Expected: migration applies cleanly.
- [ ] **Step 2:** Create `.env.test` (`DATABASE_URL` → database `audiobook_test`, dummy S3/auth values, `NODE_ENV=test`). `test/global-setup.ts` loads `.env.test` and runs `prisma migrate reset --force --skip-seed`. Register it in `vitest.config.ts` (`globalSetup`, plus `setupFiles` that load `.env.test` into `process.env`).
- [ ] **Step 3: Write failing test** `test/seed.test.ts`:

```ts
beforeEach(resetDb);
it("seeds every permission and the system listener role", async () => {
  expect(await prisma.permission.count()).toBe(PERMISSIONS.length);
  const listener = await prisma.role.findUniqueOrThrow({ where: { key: "listener" } });
  expect(listener.isSystem).toBe(true);
});
it("seedAccessControl is idempotent", async () => {
  await seedAccessControl(prisma);
  expect(await prisma.role.count()).toBe(SEED_ROLES.length);
});
it("moderator gets exactly its seed permissions", async () => { /* compare key sets */ });
```
- [ ] **Step 4:** Run `pnpm --filter @audiobook/api test seed`. Expected: FAIL (`seedAccessControl` missing).
- [ ] **Step 5:** Implement `prisma/seed/access-control.ts` and `test/helpers/db.ts`. Rewrite `prisma/seed.ts`: `seedAccessControl` → super admin via `auth.api.signUpEmail` (skip if the email exists), then set `isSuperAdmin: true, emailVerified: true` → genres (Fantasy, Mystery, Science Fiction, Non-fiction, Biography, Self-help, History, Romance) → the existing three sample books as `PUBLISHED`, owned by the super admin, with `externalAudioUrl` pointing at a public sample MP3 and `slug` from title.
- [ ] **Step 6:** Run `pnpm --filter @audiobook/api test` and `pnpm --filter @audiobook/api db:seed` (dev DB). Expected: PASS; seed logs the super admin email.
- [ ] **Step 7:** Add a `minio` service to compose (ports 9000/9001, volume, healthcheck) plus a one-shot `minio-init` (`mc mb` bucket, `mc anonymous set download` on `bucket/covers`). Commit: `feat(api): new schema with access control, search vector, seed`.

---

### Task 4: Access control — resolver, middleware, `canListen`, `/api/me`

**Files:**
- Create: `apps/api/src/features/access-control/{service.ts, middleware.ts, can-listen.ts, server/route.ts}`, `apps/api/test/helpers/factories.ts`, `apps/api/test/access-control.test.ts`
- Modify: `apps/api/src/lib/authHelper/auth-middleware.ts`, `apps/api/src/app.ts`

**Interfaces:**
- Consumes: `PermissionContext`, `hasPermission`, `hasAnyPermission` (Task 2); schema (Task 3).
- Produces:
  - `ApiSession.user` gains `emailVerified: boolean`, `isSuperAdmin: boolean`. `authMiddleware` returns **403 `{ error: "Account banned", code: "BANNED" }`** when `bannedAt` is set. `optionalAuthMiddleware` sets `session` or `null`, never rejects.
  - `resolvePermissionContext(userId: string, isSuperAdmin: boolean): Promise<PermissionContext>` (union of the user's role permissions).
  - `accessMiddleware`: after `authMiddleware`, sets `c.var.access: PermissionContext` (once per request).
  - `requirePermission(...keys: PermissionKey[])`: 403 `{ error: "Forbidden", code: "FORBIDDEN" }` unless `hasAnyPermission`. Includes `authMiddleware` + `accessMiddleware`, so routes use it alone.
  - `requireSuperAdmin`: 403 unless `isSuperAdmin`.
  - `canListen(user: { emailVerified: boolean } | null, book: { status: BookStatus; accessLevel: AccessLevel }): { ok: true } | { ok: false; code: "UNAUTHENTICATED" | "EMAIL_NOT_VERIFIED" | "BOOK_UNAVAILABLE" | "PREMIUM_REQUIRED" }` (check order: book status → user → verified → access level; phase 1 `PREMIUM` → `PREMIUM_REQUIRED`).
  - Routes: `GET /api/me` → `{ user: { id, name, email, image, emailVerified, isSuperAdmin }, roles: { key, name }[] }`; `GET /api/me/permissions` → `{ isSuperAdmin, permissions: PermissionKey[] }`.
  - Factories: `createUser(opts?: { email?: string; verified?: boolean; superAdmin?: boolean; roles?: ("listener"|"moderator"|"author")[]; banned?: boolean }): Promise<{ user: User; cookie: string }>` (signs up through `auth.api.signUpEmail({ asResponse: true })`, takes the `set-cookie` header, then applies the flags in the DB); `createBook(opts?: Partial<Book> & { chapters?: number; ownerId?: string }): Promise<Book & { chapters: Chapter[] }>` (defaults `PUBLISHED`, `FREE`, 2 chapters of 600 s with `audioKey: audio/<bookId>/<n>.mp3`).

- [ ] **Step 1: Write failing tests** `test/access-control.test.ts`:
  - `GET /api/me` without cookie → 401.
  - Moderator → `/api/me/permissions` returns exactly Moderator's seed keys, `isSuperAdmin: false`.
  - User with listener + author roles → union of both roles' keys.
  - Super admin → `isSuperAdmin: true`.
  - Banned user → `/api/me` 403 `code: "BANNED"`.
  - `canListen` table: `(null, published free)` → `UNAUTHENTICATED`; `(unverified, published free)` → `EMAIL_NOT_VERIFIED`; `(verified, DRAFT)` → `BOOK_UNAVAILABLE`; `(verified, ARCHIVED)` → `BOOK_UNAVAILABLE`; `(verified, published PREMIUM)` → `PREMIUM_REQUIRED`; `(verified, published FREE)` → `{ ok: true }`.
  - A throwaway route using `requirePermission("role:manage")` mounted in the test: listener → 403, super admin → 200.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/api test access-control`. Expected: FAIL.
- [ ] **Step 3:** Implement the interfaces above; mount `/me` in `app.ts`. In `auth.ts`, declare `user.additionalFields` `isSuperAdmin` and `bannedAt` with `input: false` so the session carries them.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(api): permission resolver, middleware, canListen, /me`.

---

### Task 5: Auth upgrade — verification, reset, Google, Listener hook, cookies, rate limit

**Files:**
- Create: `apps/api/src/lib/email.ts`, `apps/api/test/auth.test.ts`
- Modify: `apps/api/src/lib/authHelper/auth.ts`

**Interfaces:**
- Produces:
  - `sendEmail(msg: { to: string; subject: string; html: string }): Promise<void>`. Uses Resend when `RESEND_API_KEY` is set, otherwise logs to the console. In `NODE_ENV=test` it pushes to an in-memory outbox: `getOutbox(): EmailMsg[]`, `clearOutbox(): void`.
  - Better Auth config: `emailVerification.sendOnSignUp: true`, `autoSignInAfterVerification: true`, `sendVerificationEmail` → `sendEmail` with the link rewritten to `${WEB_URL}/verify-email?token=…`. `emailAndPassword.requireEmailVerification: false` (unverified can sign in and browse). `sendResetPassword` → `sendEmail` with `${WEB_URL}/reset-password?token=…`. `socialProviders.google` only when both Google env vars are set. `databaseHooks.user.create.after` attaches the `listener` role. `advanced.crossSubDomainCookies: { enabled: !!COOKIE_DOMAIN, domain: COOKIE_DOMAIN }`, `defaultCookieAttributes: { sameSite: "lax", secure: isProd }`. `rateLimit: { enabled: true, window: 60, max: 20 }` (disabled in test).

- [ ] **Step 1: Write failing tests** `test/auth.test.ts`:
  - Sign up → user has the `listener` role.
  - Sign up → outbox has 1 email to that address whose html contains `http://localhost:3001/verify-email?token=`.
  - `POST /api/auth/request-password-reset` (`redirectTo` `/reset-password`) → outbox email contains `/reset-password`.
  - An unverified user can `POST /api/auth/sign-in/email` → 200.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Add the new env vars to `.env.example` with comments. Commit: `feat(api): email verification, password reset, google, listener role on signup`.

---

### Task 6: Storage lib (S3 / MinIO)

**Files:**
- Create: `apps/api/src/lib/storage.ts`, `apps/api/test/storage.test.ts`

**Interfaces:**
- Produces:
  - `UPLOAD_RULES = { cover: { types: ["image/jpeg","image/png","image/webp"], maxBytes: 5_242_880, prefix: "covers" }, audio: { types: ["audio/mpeg","audio/mp4","audio/x-m4a","audio/aac","audio/ogg"], maxBytes: 524_288_000, prefix: "audio" } } as const`
  - `buildObjectKey(kind: "cover" | "audio", bookId: string, contentType: string): string` → `${prefix}/${bookId}/${uuid}.${ext}` (ext from a content-type map).
  - `presignPut(key: string, contentType: string, sizeBytes: number): Promise<{ url: string; expiresAt: string }>` (900 s).
  - `presignGet(key: string): Promise<{ url: string; expiresAt: string }>` (3600 s).
  - `publicCoverUrl(key: string | null): string | null` → `${S3_PUBLIC_BASE_URL}/${key}`.
  - `objectExists(key: string): Promise<boolean>` (HeadObject).
  - `deleteObjects(keys: string[]): Promise<{ failed: string[] }>` (never throws; logs failures).
  - `putObjectFromStream(key: string, body: ReadableStream | NodeJS.ReadableStream, contentType: string): Promise<void>` (used by the LibriVox copy; `@aws-sdk/lib-storage` `Upload`).

- [ ] **Step 1: Write failing tests:** `buildObjectKey("audio","b1","audio/mpeg")` matches `/^audio\/b1\/[0-9a-f-]{36}\.mp3$/`; `presignGet("audio/b1/x.mp3")` URL contains `audio/b1/x.mp3` and `X-Amz-Expires=3600`; `presignPut` contains `X-Amz-Expires=900`; `publicCoverUrl(null) === null`; `publicCoverUrl("covers/b/x.jpg") === "<S3_PUBLIC_BASE_URL>/covers/b/x.jpg"`. (Presigning is offline, so no network is needed.)
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (one `S3Client` with `forcePathStyle` and an optional `endpoint`). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): s3 storage helpers`.

---

### Task 7: Shared DTOs + request schemas

**Files:**
- Create: `packages/shared/src/dto.ts`, `packages/shared/src/schemas/{books,progress,bookmarks,library,reviews,admin-books,uploads,admin-users,admin-roles,imports}.ts`, `packages/shared/test/schemas.test.ts`
- Modify: `packages/shared/src/index.ts`; delete `apps/api/src/features/progress/schema.ts` (moved).

**Interfaces:**
- Produces:
  - DTOs: `BookCard { id, slug, title, authorName, narrator: string|null, coverUrl: string|null, totalDurationSec, ratingAvg, ratingCount, accessLevel }`; `ChapterPublic { id, title, order, durationSec }`; `BookDetail = BookCard & { description, language, publishedYear, genres: { id, name, slug }[], chapters: ChapterPublic[] }`; `Paginated<T> { items: T[]; nextCursor: string | null }`; `ProgressItem { book: BookCard; chapterId; positionSec; completedAt: string|null; updatedAt; available: boolean }`.
  - Schemas: `bookListQuery` = `paginationQuery` + `{ q?: string (trim, max 200), genre?: string (slug), language?: string, length?: "short"|"medium"|"long", sort: "relevance"|"newest"|"top_rated" default "newest" }`; `upsertProgressBody { chapterId, positionSec: int ≥0 }`; `createBookmarkBody { bookId, chapterId, positionSec, note?: string max 500 }`; `updateBookmarkBody { note: string max 500 | null }`; `libraryQuery { shelf: "saved"|"in_progress"|"finished" }` + pagination; `upsertReviewBody { rating: int 1..5, body?: string max 2000 }`; `createBookBody { title 1..200, authorName 1..200, narrator?, description? max 5000, language default "en", publishedYear? int 0..2100, genreIds: string[] max 5, accessLevel default "FREE" }`; `updateBookBody = createBookBody.partial() & { coverKey?: string | null }`; `setBookStatusBody { status: BookStatus }`; `createChapterBody { title 1..200, durationSec int 1..86400, audioKey? , externalAudioUrl? url }` refined to exactly one of the two; `reorderChaptersBody { chapterIds: string[] min 1 }`; `presignUploadBody { kind: "cover"|"audio", bookId, contentType, sizeBytes int >0 }`; `setUserRolesBody { roleIds: string[] }`; `roleBody { name 1..50, permissionKeys: PermissionKey[] }`; `startImportBody { externalId: string, copyToStorage: boolean default false }`.
  - Length buckets (exact): short `< 10800` s, medium `10800..36000`, long `> 36000`.

- [ ] **Step 1: Write failing tests:** `createChapterBody` rejects both/neither audio fields; `upsertReviewBody` rejects rating 0 and 6; `bookListQuery.parse({}).sort === "newest"`; `createBookBody` rejects 6 genres.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Rebuild shared.
- [ ] **Step 5:** Commit: `feat(shared): dto types and request schemas`.

---

### Task 8: Catalogue read API — books, genres, home

**Files:**
- Create: `apps/api/src/features/books/{service.ts, mappers.ts}`, `apps/api/src/features/genres/server/route.ts`, `apps/api/src/features/home/{service.ts, server/route.ts}`, `apps/api/test/catalogue.test.ts`
- Modify: `apps/api/src/features/books/server/route.ts`, `apps/api/src/app.ts`

**Interfaces:**
- Consumes: `bookListQuery`, DTOs (Task 7), `publicCoverUrl` (Task 6), `optionalAuthMiddleware` (Task 4).
- Produces:
  - `toBookCard(book): BookCard`, `toBookDetail(book): BookDetail` in `books/mappers.ts` (reused by later tasks).
  - `listBooks(query): Promise<Paginated<BookCard>>`. With `q`: filter `searchVector @@ websearch_to_tsquery('simple', q) OR title % q`, order `ts_rank` desc when `sort=relevance` (raw SQL via `prisma.$queryRaw` to fetch ids, then hydrate with `findMany`). Without `q`: plain Prisma. `top_rated` = `ratingAvg desc, ratingCount desc`.
  - `GET /api/books` (public), `GET /api/books/:slug` (public, 404 `BOOK_NOT_FOUND` unless published), `GET /api/genres` → `{ genres }` (only genres with ≥1 published book, plus `bookCount`; `?all=1` returns every genre, used by the admin book form), `POST /api/genres { name }` / `PATCH /api/genres/:id` / `DELETE /api/genres/:id` (`genre:manage`; slug derived from name; 409 `GENRE_EXISTS`), `GET /api/home` → `{ continueListening: ProgressItem[] (only when signed in, not completed, max 12), newReleases: BookCard[12], topRated: BookCard[12] (ratingCount ≥ 3), genreRows: { genre, books: BookCard[12] }[] }`.

- [ ] **Step 1: Write failing tests** `test/catalogue.test.ts`:
  - The list excludes DRAFT/PENDING/ARCHIVED books.
  - Pagination: 30 books, `limit=24` → 24 items + `nextCursor`; the next page has 6 and `nextCursor: null`.
  - `q=harbor` finds "Harbor Lights"; `q=harbr` (typo) still finds it (trigram).
  - **Review Focus 1:** `q=C%2B%2B`, `q=%22harbor`, `q=a%20%26%20b`, `q=%20` → all 200.
  - `genre=fantasy` filter; `length=short` excludes a 4h book; `sort=top_rated` order.
  - `GET /api/books/:slug` for a draft → 404; for a published book → chapters ordered and **no** `audioKey`/`externalAudioUrl` in the body.
  - `GET /api/home` anonymous → `continueListening: []`; signed in with progress → contains the book.
  - `topRated` excludes a book with `ratingCount` 2.
  - `POST /api/genres` as a listener → 403; as super admin → 201 with slug `science-fiction` for "Science Fiction"; a duplicate name → 409 `GENRE_EXISTS`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): catalogue listing, search, genres, home rows`.

---

### Task 9: Streaming, progress, bookmarks

**Files:**
- Modify: `apps/api/src/features/chapters/server/route.ts`, `apps/api/src/features/progress/server/route.ts`
- Create: `apps/api/src/features/progress/service.ts`, `apps/api/src/features/bookmarks/{service.ts, server/route.ts}`, `apps/api/test/listening.test.ts`

**Interfaces:**
- Consumes: `canListen`, `presignGet`, `toBookCard`, schemas.
- Produces:
  - `GET /api/chapters/:id/stream` (auth) → `{ url, expiresAt: string | null }`. External audio returns the URL with `expiresAt: null`. A failed `canListen` → 401 (`UNAUTHENTICATED`), 403 (`EMAIL_NOT_VERIFIED`, `PREMIUM_REQUIRED`), 404 (`BOOK_UNAVAILABLE`).
  - The old `GET /api/chapters/:id` is removed (chapter info comes from the book detail).
  - `PUT /api/progress/:bookId` → `{ progress }`: 400 `CHAPTER_NOT_IN_BOOK` if the chapter is not in the book; `positionSec` clamped to `[0, chapter.durationSec]`; `completedAt = now` when the chapter is the last and `positionSec >= durationSec - 30`, otherwise `null` (re-listening clears it).
  - `GET /api/progress/:bookId` → `{ progress: Progress | null }` (200, not 404).
  - `GET /api/progress?status=in_progress|finished` + pagination → `Paginated<ProgressItem>` with `available = book.status === "PUBLISHED"`.
  - Bookmarks (all auth, own only; another user's id → 404): `GET /api/bookmarks?bookId=` → `{ bookmarks }` ordered by chapter order then position; `POST /api/bookmarks` (400 `CHAPTER_NOT_IN_BOOK`) → 201; `PATCH /api/bookmarks/:id`; `DELETE /api/bookmarks/:id` → 204.

- [ ] **Step 1: Write failing tests** `test/listening.test.ts`:
  - Stream: verified user → 200, URL contains the chapter's `audioKey`, `X-Amz-Expires=3600`; unverified → 403 `EMAIL_NOT_VERIFIED`; anonymous → 401; **Review Focus 5:** book archived → 404 `BOOK_UNAVAILABLE`; external chapter → `expiresAt: null`.
  - **Review Focus 2:** progress with another book's chapter → 400 `CHAPTER_NOT_IN_BOOK`; `positionSec: 99999` on a 600 s chapter → stored 600.
  - Last chapter at 580/600 → `completedAt` set; then PUT at 100 → `completedAt` null.
  - `GET /api/progress/:bookId` with none → `{ progress: null }` 200.
  - **Review Focus 5:** progress list after archiving the book → item present with `available: false`.
  - Bookmarks: create/list/patch/delete; user B patching A's bookmark → 404.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): chapter streaming, progress completion, bookmarks`.

---

### Task 10: Library + reviews

**Files:**
- Create: `apps/api/src/features/library/{service.ts, server/route.ts}`, `apps/api/src/features/reviews/{service.ts, server/route.ts}`, `apps/api/src/lib/rate-limit.ts`, `apps/api/test/library-reviews.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/library?shelf=saved` → `Paginated<{ book: BookCard; addedAt; available }>`. `in_progress`/`finished` delegate to the progress list (Task 9).
  - `PUT /api/library/:bookId` → 200 (idempotent; 404 if the book isn't published). `DELETE /api/library/:bookId` → 204 (idempotent).
  - `GET /api/library/:bookId` → `{ saved: boolean }`.
  - `GET /api/reviews?bookId=` (public) + pagination → `Paginated<{ id, rating, body, createdAt, updatedAt, user: { id, name, image } }>`, newest first. `GET /api/reviews/mine/:bookId` → `{ review | null }`.
  - `PUT /api/reviews/:bookId` (auth, verified not required) → `{ review }`. `DELETE /api/reviews/:bookId` (own) → 204. `DELETE /api/reviews/id/:reviewId` → `requirePermission("review:delete:any")` → 204.
  - `recomputeRating(tx, bookId): Promise<void>`: aggregates `avg(rating)` (rounded to 2 dp) and `count` into the Book, inside the same `$transaction` as each review write/delete.
  - `rateLimit({ key: (c) => string, max: number, windowSec: number })` in-memory middleware → 429 `RATE_LIMITED`. Applied to review writes: 10 / 60 s per user. Disabled when `NODE_ENV=test` unless the test opts in via `rateLimit.enableForTest()`.

- [ ] **Step 1: Write failing tests:** save/unsave idempotency; `saved` shelf lists the book; an archived saved book shows `available: false`; reviews 5 and 2 from two users → book `ratingAvg 3.5`, `ratingCount 2`; editing a review updates the average; deleting your own updates it; moderator deletes another user's review → 204, listener → 403; second PUT by the same user updates instead of duplicating; the rate limit (opt-in) returns 429 on the 11th write.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): library shelves and reviews with rating aggregation`.

---

### Task 11: Admin books, chapters, uploads

**Files:**
- Create: `apps/api/src/features/admin-books/{service.ts, chapters.service.ts, server/route.ts}`, `apps/api/src/features/uploads/{service.ts, server/route.ts}`, `apps/api/src/lib/slug.ts`, `apps/api/test/admin-books.test.ts`

**Interfaces:**
- Consumes: `requirePermission`, `canOnResource`, `requireSuperAdmin`, storage helpers, schemas.
- Produces (all under `/api/admin`):
  - `uniqueSlug(title: string, exists: (slug) => Promise<boolean>): Promise<string>` (`harbor-lights`, `harbor-lights-2`, …).
  - `GET /books?q&status` + pagination. Requires `book:update:any` or `book:update:own`; `own`-only users see `ownerId = me`.
  - `POST /books` (`book:create`) → 201 `{ book }`, status `DRAFT`, `ownerId = me`, source `UPLOAD`.
  - `GET /books/:id` → full book incl. chapters with keys, `coverUrl`, genres, owner. 403 unless `canOnResource(update)`.
  - `PATCH /books/:id` (`canOnResource book:update`). A `coverKey` must start with `covers/<id>/` (400 `INVALID_KEY`); the previous cover object is deleted.
  - `POST /books/:id/status`: `PUBLISHED` needs `book:publish` **and** ≥1 chapter (400 `NO_CHAPTERS`); `ARCHIVED` needs `canOnResource book:delete`; `DRAFT`/`PENDING` need `canOnResource book:update`.
  - `DELETE /books/:id` (`requireSuperAdmin`): 409 `NOT_ARCHIVED` unless archived; deletes the DB row (cascade) then `deleteObjects([cover, ...audio])` → 204.
  - Chapters: `POST /books/:id/chapters` (appends `order = max+1`; an `audioKey` must start with `audio/<id>/` and `objectExists`, else 400 `INVALID_KEY`) → 201; `PATCH /books/:id/chapters/:chapterId { title }`; `PUT /books/:id/chapters/order { chapterIds }` (must be exactly the book's chapter ids, else 400 `ORDER_MISMATCH`); `DELETE /books/:id/chapters/:chapterId` (compacts orders to 1..n, deletes the audio object). Every chapter change recomputes `totalDurationSec` in the same transaction.
  - Reorder algorithm (**Review Focus 3**): in one transaction, first set every chapter's `order = -(index+1)`, then set `order = index+1`.
  - `POST /uploads/presign` → `{ key, uploadUrl, expiresAt }`. Validates against `UPLOAD_RULES` (400 `UNSUPPORTED_TYPE` / `FILE_TOO_LARGE`) and `canOnResource(book:update)` on `bookId`.

- [ ] **Step 1: Write failing tests** (`vi.mock("#src/lib/storage")` so `objectExists` → true and `deleteObjects` is a spy):
  - Listener → `POST /books` 403. Super admin → 201 with `status: "DRAFT"` and `slug: "harbor-lights"`; a second book with the same title gets `harbor-lights-2`.
  - Author (own) can PATCH their book, gets 403 on another's; `GET /books` for the author lists only theirs.
  - Publishing with 0 chapters → 400 `NO_CHAPTERS`; the author has no `book:publish` → 403; the moderator can publish.
  - Chapter append sets orders 1, 2, 3 and `totalDurationSec` equals the sum; a chapter with key `audio/<otherBook>/x.mp3` → 400 `INVALID_KEY`.
  - **Review Focus 3:** reorder `[c3, c2, c1]` → orders match, no constraint error; a missing id → 400 `ORDER_MISMATCH`.
  - Deleting the middle chapter compacts orders to 1, 2 and calls `deleteObjects` with its key.
  - Permanent delete of a PUBLISHED book → 409; ARCHIVED → 204 and `deleteObjects` called with the cover + all audio keys; a moderator → 403.
  - Presign: `audio/mpeg` 10 MB → 200 with key prefix `audio/<bookId>/`; `application/pdf` → 400 `UNSUPPORTED_TYPE`; 6 MB cover → 400 `FILE_TOO_LARGE`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): admin books, chapters, uploads with own/any permissions`.

---

### Task 12: Admin users + roles

**Files:**
- Create: `apps/api/src/features/admin-users/{service.ts, server/route.ts}`, `apps/api/src/features/admin-roles/{service.ts, server/route.ts}`, `apps/api/test/admin-users-roles.test.ts`

**Interfaces:**
- Produces (under `/api/admin`):
  - `GET /users?q` + pagination (`user:read`) → `{ id, name, email, image, emailVerified, isSuperAdmin, bannedAt, createdAt, roles: { id, key, name }[] }`. `GET /users/:id` likewise.
  - `PUT /users/:id/roles { roleIds }` (`role:manage`) → replaces the user's roles. Unknown role id → 400.
  - `POST /users/:id/ban` / `POST /users/:id/unban` (`user:ban`). Banning yourself or a super admin → 403 `CANNOT_BAN`. Ban sets `bannedAt` and deletes all of the user's `Session` rows.
  - `GET /permissions` (`role:manage`) → `{ permissions: { key, description }[] }`.
  - `GET /roles` (`role:manage`) → `{ roles: { id, key, name, isSystem, permissionKeys, userCount }[] }`. `POST /roles` → 201 (key = slug of name; 409 `ROLE_EXISTS`). `PATCH /roles/:id { name?, permissionKeys? }`: renaming a system role → 409 `SYSTEM_ROLE`. `DELETE /roles/:id`: system → 409 `SYSTEM_ROLE`; otherwise removes it from users → 204.

- [ ] **Step 1: Write failing tests:**
  - A moderator can list users (has `user:read`) but `PUT roles` → 403.
  - Super admin assigns `author` → that user's `/api/me/permissions` now includes `book:create`.
  - **Review Focus 4:** a user with `user:ban` banning themselves → 403; banning a super admin → 403.
  - After a ban, the banned user's old cookie on `/api/me` → 401/403 (session gone or banned).
  - Unban restores access after a fresh sign-in.
  - Deleting or renaming Listener → 409; editing Listener's permissions → 200.
  - Creating a "Editor" role with `book:update:any`, assigning it, then the user can PATCH any book.
  - `GET /permissions` returns `PERMISSIONS.length` entries.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat(api): admin user management and editable roles`.

---

### Task 13: LibriVox import

**Files:**
- Create: `apps/api/src/features/imports/{librivox.ts, mapper.ts, queue.ts, service.ts, server/route.ts}`, `apps/api/test/fixtures/librivox-search.json`, `apps/api/test/fixtures/librivox-book.json`, `apps/api/test/imports.test.ts`

**Interfaces:**
- Produces:
  - `librivoxSearch(q: string): Promise<LibrivoxSearchResult[]>`: `GET https://librivox.org/api/feed/audiobooks?title=^<q>&format=json&extended=1&limit=20` (and `author=` when the title search is empty). `LibrivoxSearchResult { externalId, title, authors: string, language, totalTimeSecs, sectionCount, alreadyImported: boolean }`.
  - `librivoxFetchBook(externalId: string): Promise<unknown>` (`?id=<id>&extended=1&format=json`).
  - `mapLibrivoxBook(raw: unknown): ImportedBook` (pure): `{ title, authorName (authors joined "first last", ", "), description (HTML stripped), language, publishedYear: number|null (copyright_year), coverSourceUrl: string|null, chapters: { title, order, durationSec, sourceUrl }[] }`. Sections are sorted by `section_number`; `playtime` is seconds (string → int); `listen_url` → `sourceUrl`. Throws `ImportMapError` if there are no sections.
  - `enqueueImport(jobId: string): void` + an in-process sequential worker. `runImport(jobId)`: sets RUNNING → fetch → map → create Book (`source LIBRIVOX`, `sourceExternalId`, `status DRAFT`, owner = job creator, `accessLevel FREE`) with chapters (`externalAudioUrl = sourceUrl`, or copy into `audio/<bookId>/…` via `putObjectFromStream` when `copyToStorage`) → DONE with `bookId`; any error → FAILED with `error` message (the book is not created; partial S3 objects are deleted). On boot, jobs left `RUNNING`/`QUEUED` are re-enqueued.
  - Routes (`book:import`): `GET /api/admin/imports/search?q=` → `{ results }`; `POST /api/admin/imports` → 201 `{ job }` (409 `ALREADY_IMPORTED` if a Book or an active job exists for that id); `GET /api/admin/imports` + pagination → jobs newest first; `GET /api/admin/imports/:id` → `{ job }`.

- [ ] **Step 1: Record fixtures:** save one real search response and one book response (`curl` the two URLs above for a short public-domain title) into `test/fixtures/`.
- [ ] **Step 2: Write failing tests** (stub global `fetch` with the fixtures):
  - `mapLibrivoxBook(fixture)` → chapters sorted, durations are ints > 0, description has no `<` tags.
  - Mapping a book with `sections: []` throws `ImportMapError`.
  - `POST /api/admin/imports` as a listener → 403; as super admin → 201 QUEUED; `await runImport(job.id)` → DONE, book DRAFT with `source LIBRIVOX` and chapter count = fixture sections.
  - Re-import of the same id → 409 `ALREADY_IMPORTED`; search marks it `alreadyImported: true`.
  - fetch rejecting → job FAILED with `error` set, no Book created.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run → PASS.
- [ ] **Step 6:** Commit: `feat(api): librivox search and background import jobs`.

---

### Task 14: Readiness, OpenAPI, docs, full verification

**Files:**
- Modify: `apps/api/src/app.ts`, `apps/api/src/openapi.ts`, `README.md`, `docker-compose.yml` (healthcheck → `/api/ready`)
- Create: `apps/api/test/ready.test.ts`

**Interfaces:**
- Produces: `GET /api/ready` → 200 `{ status: "ready" }` when `SELECT 1` succeeds, 503 `{ status: "unavailable" }` otherwise.

- [ ] **Step 1: Write failing test:** `/api/ready` → 200; with `prisma.$queryRaw` mocked to throw → 503.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Update `openapi.ts` so every route from Tasks 4–13 appears (path, method, auth requirement, request schema). Update the README: monorepo layout, `pnpm` commands, env table, how to create the super admin (`pnpm --filter @audiobook/api db:seed`), MinIO console URL.
- [ ] **Step 6: Full verification:** `pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && docker compose up --build -d`, then `curl localhost:3000/api/ready` and open `localhost:3000/api/docs`. Expected: all green, `{"status":"ready"}`, Swagger lists the new routes.
- [ ] **Step 7:** Commit: `feat(api): readiness probe, openapi coverage, docs`.
