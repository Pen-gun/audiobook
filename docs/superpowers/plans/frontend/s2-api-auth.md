# S2 API, Auth and Permissions Client Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `apps/web` one typed, credentialed path to the API: client, unwrapping, errors, query setup and keys, Better Auth client, the current user on client and server, and permission checks.

**Architecture:** `hc<AppType>` (types imported from `@audiobook/api/src/app`) with a fetch wrapper that adds `credentials: "include"`. `unwrap<T>()` turns the API envelope into data or an `ApiError`. TanStack Query holds server state, with global error handling for `BANNED`. Server components read the user with `getServerMe()`, which forwards cookies.

**Tech Stack:** hono/client 4.12, better-auth 1.7 (`better-auth/react`), @tanstack/react-query 5, sonner, MSW 2, Vitest 5.

**Spec:** `docs/superpowers/specs/frontend/shared/s2-api-auth.md`

## Global Constraints

- All API calls go through `lib/rpc.ts`. The only exception is `keepalivePut`, which builds its URL from `API_URL`.
- Envelope: success `{ statusCode, data, message, success: true }`. Error `{ statusCode, data: null, success: false, message, errors, code? }`.
- Query keys come only from `qk` in `lib/query-keys.ts`, exactly as tabled in the spec.
- Client code imports only types and zod schemas from `@audiobook/shared`, never `encodeCursor` or `decodeCursor`.
- Toast copy: **Your account has been suspended.** Offline message: **You seem to be offline. Check your connection and try again.**
- Each commit message ends with the session's Co-Authored-By line.

## Review Focus

1. **Open redirect through `returnTo`:** `?returnTo=//evil.com` or `https://evil.com` must fall back to `/`. → Task 1 test `safeReturnTo rejects external targets`.
2. **Non-JSON error bodies** (proxy 502 HTML page): `unwrap` must throw `ApiError("Something went wrong", 502)` and not crash on `JSON.parse`. → Task 1 test `unwrap handles non-json body`.
3. **Network down:** `fetch` rejects with `TypeError` → `ApiError` with status 0, and the query retries at most twice. → Task 1 test `unwrap maps network failure`; Task 2 test `retries only 0 and 5xx`.
4. **Banned mid-session:** several queries fail with `BANNED` at once → `signOut` is called exactly once. → Task 2 test `banned handled once`.
5. **Signed-out `useMe`:** a 401 must resolve to `null`, never an error state that shows `SectionError` in the navbar. → Task 3 test `useMe returns null on 401`.

---

### Task 1: Client, env, errors, unwrap, return-to, keepalive

**Files:** Create `apps/web/lib/{env,rpc,api-error,unwrap,keepalive,return-to,api-types}.ts`, `apps/web/.env.example` (`NEXT_PUBLIC_API_URL=http://localhost:3000`, `NEXT_PUBLIC_GOOGLE_AUTH=0`, `NEXT_PUBLIC_COVER_HOST=http://localhost:8333`). Tests: `lib/unwrap.test.ts`, `lib/return-to.test.ts`, `lib/rpc.typecheck.ts` (compile-only).

**Interfaces:**
- Produces: `API_URL: string`, `GOOGLE_AUTH_ENABLED: boolean`. `client` (the `hc<AppType>` instance). `class ApiError extends Error { constructor(message: string, status: number, code?: string); status: number; code?: string }`. `unwrap<T>(resOrPromise: Response | Promise<Response>): Promise<T>`. `unwrapVoid(resOrPromise): Promise<void>`. `keepalivePut(path: string, body: unknown): void` (path like `/api/progress/abc`). `safeReturnTo(raw: string | null | undefined): string`. `lib/api-types.ts` re-exporting (type-only) every DTO named in the spec's DTO block from `@audiobook/shared` (S0 Task 2 created them there).

- [ ] **Step 1: Write the failing tests.**
  - `unwrap returns data`: MSW `GET {API}/books/x` → `ok({ book: { id: "1" } })`. Expect `await unwrap(client.api.books[":slug"].$get({ param: { slug: "x" } }))` to equal `{ book: { id: "1" } }`.
  - `unwrap throws ApiError`: `fail(403, "Verify your email to listen", "EMAIL_NOT_VERIFIED")`. Expect it to reject with `{ status: 403, code: "EMAIL_NOT_VERIFIED", message: "Verify your email to listen" }`.
  - `unwrap handles non-json body`: `new HttpResponse("<html>", { status: 502 })`. Expect `{ status: 502, message: "Something went wrong" }`.
  - `unwrap maps network failure`: `HttpResponse.error()`. Expect `{ status: 0, message: "You seem to be offline. Check your connection and try again." }`.
  - `unwrapVoid accepts 204`.
  - `safeReturnTo rejects external targets`: each of `"//evil.com"`, `"/\\evil"`, `"https://evil.com"`, `""`, `null` and `"books"` → `"/"`. `"/books/moby-dick?x=1"` passes unchanged.
  - `rpc.typecheck.ts`: `// @ts-expect-error` on `client.api.books[":slug"].$get({ param: { id: "x" } })`.
- [ ] **Step 2:** Run `pnpm --filter @audiobook/web test lib/` and `pnpm --filter @audiobook/web typecheck`. Expected: FAIL.
- [ ] **Step 3:** Implement. `rpc.ts`: `hc<AppType>(API_URL, { fetch: (input, init) => fetch(input, { ...init, credentials: "include" }) })`. Put `import type { AppType } from "@audiobook/api/src/app"` behind `import type` only. If `tsc` can't resolve the API's `#src/*` imports from web, add `"@audiobook/api": "workspace:*"` (already a devDependency from S1) and keep `moduleResolution: "Bundler"`. Do **not** add path aliases.
- [ ] **Step 4:** Run the tests and the typecheck. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): typed api client, unwrap and errors`.

### Task 2: Query client, keys and global error handling

**Files:** Create `apps/web/lib/query-client.tsx` (exports `makeQueryClient`, `QueryProvider`), `apps/web/lib/query-keys.ts`, `apps/web/lib/query-client.test.tsx`. Modify `app/layout.tsx` (wrap the body in `<QueryProvider>` inside `ThemeProvider`, and add `<NuqsAdapter>` from `nuqs/adapters/next/app`).

**Interfaces:**
- Consumes: `ApiError`, `authClient` (Task 3; inject it as a parameter for tests: `makeQueryClient({ onBanned })`).
- Produces: `makeQueryClient(opts: { onBanned: () => void }): QueryClient`. `<QueryProvider>{children}</QueryProvider>` wires `onBanned` to: sign out → `queryClient.clear()` → `toast("Your account has been suspended.")` → `router.replace("/sign-in")`. `qk`, exactly as the spec table.

- [ ] **Step 1: Write the failing tests.**
  - `retries only 0 and 5xx`: a query whose fn throws `ApiError("x", 500)` is called 3 times. One that throws `ApiError("x", 404)` is called once.
  - `banned handled once`: two queries both throw `ApiError("Account banned", 403, "BANNED")` → `onBanned` is called once.
  - `mutation errors toast unless meta.toast false`: spy on `toast.error`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Use a module-level `bannedHandled` flag that resets when the page reloads.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): query client, keys, banned handling`.

### Task 3: Auth client, current user, permissions, `<Can>`, server session

**Files:** Create `apps/web/lib/auth-client.ts`, `apps/web/lib/server/session.ts` (`import "server-only"`), `apps/web/lib/server/fetch-api.ts` (`import "server-only"`), `features/access-control/api/use-me.ts`, `features/access-control/api/use-permissions.ts`, `features/access-control/components/can.tsx`, `features/access-control/access.test.tsx`.

**Interfaces:**
- Produces: `authClient`, `useMe(): UseQueryResult<Me | null>`, `usePermissions(): { isLoading: boolean; isSuperAdmin: boolean; permissions: PermissionKey[]; can(key: PermissionKey): boolean; canAny(...keys: PermissionKey[]): boolean }`, `<Can perm?: PermissionKey; anyOf?: PermissionKey[]; fallback?: ReactNode>`, `getServerMe(): Promise<Me | null>`, `serverFetchApi<T>(path: string): Promise<T>` (server-only, forwards the request's cookie, `cache: "no-store"`, unwraps the envelope, throws `ApiError` with status and code on failure; `getServerMe` is built on it), `refreshAuthState(qc: QueryClient): Promise<void>` (invalidates all queries; auth pages call it after a success).

- [ ] **Step 1: Write the failing tests.**
  - `useMe returns null on 401`: MSW `GET /api/me` → `fail(401,"Unauthorized")`. The hook's `data === null` and `isError === false`.
  - `super admin can everything`: `/me/permissions` → `ok({ isSuperAdmin: true, permissions: [] })`. `can("role:manage") === true`.
  - `listener cannot publish`: `ok({ isSuperAdmin: false, permissions: [] })`. `<Can perm="book:publish">secret</Can>` renders no "secret".
  - `canAny`: permissions `["book:update:own"]`. `canAny("book:update:any","book:update:own") === true`.
  - `permissions not fetched when signed out`: `/me` is 401 and the `/me/permissions` handler is never called.
  - `serverFetchApi forwards cookie and throws ApiError`: with a mocked `headers()` cookie `a=1`, the request carries `cookie: a=1`. A `fail(404,"Book not found","BOOK_NOT_FOUND")` response rejects with `ApiError` status 404 and code `BOOK_NOT_FOUND`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Use `useMe` with `queryFn` catching `ApiError.status === 401` → `null`. For `getServerMe`, read the cookie with `(await headers()).get("cookie")`, call `fetch(`${API_URL}/api/me`, { headers: { cookie }, cache: "no-store" })`, and return `json.data` if ok, else `null`. Wrap it in try/catch → `null`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(web): auth client, current user and permission checks`.

### Task 4: Rename email branding to Earmark (API)

**Files:** Modify `apps/api/src/lib/authHelper/auth.ts:47-66` (email copy). Test: `apps/api/test/email.test.ts` (extend it).

- [ ] **Step 1: Write the failing test** (in the existing email test style): the reset email's html contains `Reset your Earmark password.`, and the verification email's html contains `Confirm your email to finish setting up Earmark.`
- [ ] **Step 2:** Run `pnpm --filter @audiobook/api test email`. Expected: FAIL.
- [ ] **Step 3:** Replace "Audiobook" with "Earmark" in those two strings. Check `EMAIL_FROM`'s default too (`Earmark <onboarding@resend.dev>`, in `apps/api/src/lib/email*.ts` where it's defined) and the README env table.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `chore(api): brand auth emails as Earmark`.

### Task 5: End-to-end fixture users

Playwright needs known accounts. The seed only creates the super admin, so add an idempotent, test-only script in the API package. Web's Playwright global setup runs it.

**Files:** Create `apps/api/scripts/e2e-users.ts`, `apps/web/e2e/global-setup.ts`, `apps/web/e2e/helpers/users.ts`, `apps/web/e2e/helpers/auth.ts`. Modify `apps/api/package.json` (script `"e2e:users": "tsx scripts/e2e-users.ts"`) and `apps/web/playwright.config.ts` (`globalSetup: "./e2e/global-setup.ts"`).

**Interfaces:**
- Produces: `E2E_USERS` in `e2e/helpers/users.ts`:
  ```ts
  export const E2E_USERS = {
    listener:   { email: "listener@e2e.test",   password: "listen-e2e-123", name: "Ada Listener" },   // verified, Listener role
    unverified: { email: "unverified@e2e.test", password: "listen-e2e-123", name: "Una Verified" },   // emailVerified false
    moderator:  { email: "moderator@e2e.test",  password: "listen-e2e-123", name: "Mo Derator" },     // verified, Listener + Moderator
    banned:     { email: "banned@e2e.test",     password: "listen-e2e-123", name: "Ban Ned" },        // verified, bannedAt set
    admin:      { email: process.env.SUPER_ADMIN_EMAIL!, password: process.env.SUPER_ADMIN_PASSWORD! },
  } as const;
  ```
- Produces: `signInAs(page: Page, user: { email: string; password: string }): Promise<void>`. It uses the real `/sign-in` form once P5 exists. Until then it posts to `${API_URL}/api/auth/sign-in/email` through `page.request` with `Origin: http://localhost:3001`, so the cookie lands in the browser context.

- [ ] **Step 1:** Write `scripts/e2e-users.ts`. It refuses to run when `NODE_ENV === "production"`. For each user it calls `auth.api.signUpEmail` if the user is missing, then `prisma.user.update` for `emailVerified`/`bannedAt`, and adds the moderator role by key `moderator`. It is idempotent.
- [ ] **Step 2:** Run it twice: `pnpm --filter @audiobook/api e2e:users`. Expected: both runs exit 0, and the second creates nothing new.
- [ ] **Step 3:** In `global-setup.ts`, run that command with `execSync` (`stdio: "inherit"`) from the repo root.
- [ ] **Step 4:** Run `pnpm --filter @audiobook/web test:e2e smoke`. Expected: PASS, with the users created.
- [ ] **Step 5:** Commit `test(web): e2e fixture users`.
