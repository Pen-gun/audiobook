# S0 API Prep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three API-side changes the frontend depends on: typed response bodies in `hc<AppType>`, response DTO types in `@audiobook/shared`, and a title on import jobs.

**Architecture:** `apiJson` gains a generic success type so Hono's typed client infers `data`. The wire-shape DTO types (dates as ISO strings) move to `packages/shared/src/dto.ts`, and the API services declare them as return types. `ImportJob` gets a nullable `title`, which the import worker sets when it fetches the LibriVox book. No route, status code or JSON shape changes.

**Tech Stack:** Hono 4 (`hono/client`), Prisma 7 migrations, Vitest (`expectTypeOf`), TypeScript strict.

**Spec:** `docs/superpowers/specs/frontend/README.md` → "Decisions (2026-12-24)" rows 1, 2 and 6. The DTO names and fields are in `docs/superpowers/specs/frontend/shared/s2-api-auth.md`, in the "Response DTO types" code block.

## Global Constraints

- **No behaviour change.** Every existing API test passes unchanged: `pnpm --filter @audiobook/api test`. JSON bodies stay byte-for-byte the same, including `data: null` for empty success bodies.
- DTO types describe the JSON on the wire: `Date` fields become `string` (ISO 8601).
- `packages/shared` stays browser-safe. Only types and zod are added, with no Node imports.
- `pnpm --filter @audiobook/api typecheck` and `pnpm --filter @audiobook/shared typecheck` (if defined) pass.
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Error responses must stay untyped as success.** For a route that can return either `{ book }` or a 404 error, the client's success `data` type is the success body only. → Task 1 type test `error branch excluded`.
2. **An empty success body** (none exist today, but the helper allows it) keeps `data: null` at runtime and types as `null`. → Task 1 test `empty body is null`.
3. **Dates:** a service that returns a Prisma `Date` where the DTO says `string` must convert with `.toISOString()`, never by casting. `c.json` already stringifies, but the type must be honest. → Task 2 reviewer checks every `createdAt`/`updatedAt`/`bannedAt`/`addedAt`/`completedAt`.
4. **A job that fails before the LibriVox fetch** keeps `title: null`. → Task 3 test.
5. **Re-running the migration on the seeded dev DB** must not fail: the column is nullable with no default. → Task 3 migration step.

---

### Task 1: Generic `apiJson`

**Files:** Modify `apps/api/src/lib/apiHelper/api-response.ts`. Create `apps/api/test/client-types.test.ts`.

**Interfaces:**
- Produces: `apiJson<TBody extends ApiBody>(c, body: TBody, statusCode?)`. On the success path it returns `c.json(ApiResponse<SuccessData<TBody>>)` typed so `hc<AppType>` infers `data: SuccessData<TBody>`, where `type SuccessData<T> = keyof Omit<T, "success"> extends never ? null : Omit<T, "success">`. Error bodies (those containing `error`) must type as the error envelope, not as `ApiResponse`. Overloads or a conditional return type are both fine; choose whichever keeps every existing call site compiling without edits.

- [ ] **Step 1: Write the failing type tests** in `test/client-types.test.ts`, using `hc<AppType>` from `hono/client` and vitest's `expectTypeOf` on `Awaited<ReturnType<...json>>` narrowed to `success: true`:
  - `book detail data`: `client.api.books[":slug"].$get` → `data` has `book.slug: string` and `book.chapters[number].durationSec: number`.
  - `paginated list`: `client.api.books.$get` → `data.items[number].title: string`, `data.nextCursor: string | null`.
  - `error branch excluded`: the success `data` of `books[":slug"]` has no `error` key.
  - `empty body is null`: a local `apiJson(c, {})` call in a throwaway Hono app types `data` as `null`.
  - A runtime test: `GET /api/health` (or any existing public route) still returns `{ statusCode, data, message, success: true }`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/api typecheck`. Expected: FAIL on the type assertions.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm --filter @audiobook/api typecheck && pnpm --filter @audiobook/api test`. Expected: PASS, with the whole existing suite still green.
- [ ] **Step 5:** Commit `feat(api): typed success data for the rpc client`.

### Task 2: Response DTOs in `@audiobook/shared`

**Files:** Modify `packages/shared/src/dto.ts`, and the API services that build those bodies: `features/reviews/service.ts`, `features/library/service.ts`, `features/bookmarks/service.ts`, `features/progress/service.ts`, `features/admin-books/service.ts`, `features/admin-users/service.ts`, `features/admin-roles/service.ts`, `features/imports/{librivox,service}.ts`, `features/uploads/*` (presign result), `features/home/*`, `features/genres` route, and the `/me` route. Test: `apps/api/test/client-types.test.ts` (extend it).

**Interfaces:**
- Produces, exported from `@audiobook/shared` with exactly the names and fields of the S2 "Response DTO types" block: `Me`, `Permissions`, `ReviewDto`, `LibraryItemDto`, `Bookmark`, `ProgressRow`, `StreamUrl`, `Genre`, `HomeData`, `AdminChapter`, `AdminBook`, `AdminBookListItem`, `AdminUser`, `AdminRole`, `PermissionInfo`, `LibrivoxSearchResult`, `ImportJob` (including `title: string | null` from Task 3; add the field here as optional-nullable now if Task 3 hasn't landed, then Task 3 makes it required), `PresignResult`.
- If a block field disagrees with what the API really returns, the API's actual JSON wins. Fix the type to match it, and list every such difference in the report so S2's doc can be corrected.
- The API keeps its local names as aliases (e.g. `export type { ReviewDto } from "@audiobook/shared"`) so no other import breaks.

- [ ] **Step 1: Write the failing type tests:** for each DTO, `expectTypeOf` the client-inferred `data` of one route that returns it `toEqualTypeOf` the shared type. Routes: `/me` → `Me`; `/me/permissions` → `Permissions`; `/reviews?bookId` → `Paginated<ReviewDto>`; `/library?shelf=saved` → `Paginated<LibraryItemDto>`; `/bookmarks` → `{ bookmarks: Bookmark[] }`; `/progress/:bookId` → `{ progress: ProgressRow | null }`; `/chapters/:id/stream` → `StreamUrl`; `/genres` → `{ genres: Genre[] }`; `/home` → `HomeData`; `/admin/books/:id` → `{ book: AdminBook }`; `/admin/books` → `Paginated<AdminBookListItem>`; `/admin/users/:id` → `{ user: AdminUser }`; `/admin/roles` → `{ roles: AdminRole[] }`; `/admin/permissions` → `{ permissions: PermissionInfo[] }`; `/admin/imports/search` → `{ results: LibrivoxSearchResult[] }`; `/admin/imports/:id` → `{ job: ImportJob }`; `/admin/uploads/presign` → `PresignResult`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/api typecheck`. Expected: FAIL.
- [ ] **Step 3:** Implement: add the types to `dto.ts`, then annotate each service's mapper return type with them, converting `Date` with `.toISOString()`.
- [ ] **Step 4:** Run `pnpm --filter @audiobook/api typecheck && pnpm --filter @audiobook/api test`. Expected: PASS.
- [ ] **Step 5:** Commit `refactor(shared): response DTOs shared with the web`.

### Task 3: `ImportJob.title`

**Files:** Modify `apps/api/prisma/schema.prisma` (`title String?` on `ImportJob`), create the migration via `pnpm --filter @audiobook/api exec prisma migrate dev --name import_job_title`, modify `apps/api/src/features/imports/queue.ts` (set `title` from the mapped LibriVox book right after `librivoxFetchBook`, in the same update that marks progress, before chapters are processed), `packages/shared/src/dto.ts` (`title: string | null`). Test: `apps/api/test/imports.test.ts` (extend it).

- [ ] **Step 1: Write the failing tests:**
  - `job gets title when fetched`: run a job against the existing LibriVox fixture → `GET /api/admin/imports/:id` returns `job.title` equal to the fixture's title, both while RUNNING (if the test harness can observe it) and when DONE.
  - `title null before fetch`: a newly created QUEUED job → `title: null`.
  - `fetch failure keeps title null`: the LibriVox fetch mocked to throw → FAILED with `title: null`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/api test imports`. Expected: FAIL.
- [ ] **Step 3:** Implement and generate the migration.
- [ ] **Step 4:** Run `pnpm --filter @audiobook/api test`. Expected: PASS (the whole suite).
- [ ] **Step 5:** Commit `feat(api): store the librivox title on import jobs`.
