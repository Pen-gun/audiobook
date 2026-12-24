# S2 API, auth and permissions client

**Piece id:** S2 · **Needs:** S1 · **Used by:** every piece that reads or writes data
**Read with:** [Index](../README.md) (global constraints and open questions 1, 2, 4, 5) · [Design system](../2026-12-24-design-system.md) §9 (states), §12 (copy)

## Purpose and audience

S2 is the single doorway between the web app and the API. It provides:
- the typed Hono client
- envelope unwrapping and API errors as typed exceptions
- TanStack Query setup and one shared query-key factory
- the Better Auth client
- the signed-in user (in client and server components)
- permission checks: the `usePermissions` hook and the `<Can>` component
- a safe "return to" helper for after sign-in

Users don't see S2. Its visible parts are the error toasts and the "account suspended" handling.

## Files

| File | Responsibility |
|---|---|
| `lib/env.ts` | Reads `NEXT_PUBLIC_API_URL` (default `http://localhost:3000`) and `NEXT_PUBLIC_GOOGLE_AUTH` (`"1"` → true). Exports `API_URL` and `GOOGLE_AUTH_ENABLED`. |
| `lib/rpc.ts` | `client = hc<AppType>(API_URL, { fetch: credentialed fetch })`. The **only** API entry point. Requests use `cache: "no-store"`: on Back the browser may otherwise answer a fetch from its HTTP cache and bring back a signed-out user's data. |
| `lib/navigation.ts` | `leaveTo(path)`: a full page load that also reloads if the back/forward cache restores the old page. Sign-out uses it. `reloadPage()`. |
| `lib/use-return-to.ts` | `useReturnTo(): string`: the current path and query as `?returnTo=…`, for links to the auth pages. It reads the search params, so its component needs a `<Suspense>`. |
| `lib/api-error.ts` | `class ApiError extends Error { status: number; code?: string }` |
| `lib/unwrap.ts` | `unwrap<T>(res: Response \| ClientResponse): Promise<T>` and `unwrapVoid(res): Promise<void>` (for 204). |
| `lib/keepalive.ts` | `keepalivePut(path: string, body: unknown): void`. A `fetch` with `method: "PUT"`, `keepalive: true` and `credentials: "include"`. The player uses it on `pagehide`. `sendBeacon` can't send PUT, which is why this exists. |
| `lib/api-types.ts` | Re-exports the response DTO types from `@audiobook/shared` (moved there by S0 Task 2), so feature code has one import path. Nothing is declared here. |
| `lib/query-client.ts` | `makeQueryClient()` and `<QueryProvider>` (client component). |
| `lib/query-keys.ts` | `qk`, the one key factory for every feature (table below). |
| `lib/auth-client.ts` | `authClient = createAuthClient({ baseURL: API_URL, fetchOptions: { credentials: "include" } })`. Re-exports `signIn`, `signUp`, `signOut`, `useSession`. |
| `lib/server/fetch-api.ts` | `serverFetchApi<T>(path): Promise<T>`. Server-only fetch of any API path that forwards the request's `cookie` header, uses `cache: "no-store"`, unwraps the envelope and throws `ApiError` (status, code, message) on failure. Used by every server page that prefetches data. |
| `lib/server/session.ts` | `getServerMe(): Promise<Me \| null>`. A server-only fetch of `GET /api/me` that forwards the request's `cookie` header and uses `cache: "no-store"`. A 401 or 403 returns `null`. |
| `features/access-control/api/use-me.ts` | `useMe()`: query `GET /api/me`. A 401 resolves to `null`, not an error. |
| `features/access-control/api/apply-identity.ts` | `applyIdentity`, `adoptSession`, `watchIdentity` and `onIdentityChange` (see "Identity changes"). |
| `features/access-control/api/use-permissions.ts` | `usePermissions()` reads `GET /api/me/permissions` (only when `useMe()` is non-null) and returns `{ isLoading, isSuperAdmin, permissions, can(key), canAny(...keys) }`. |
| `features/access-control/components/can.tsx` | `<Can perm? anyOf? fallback?>`. Renders `children` only when allowed. |
| `lib/return-to.ts` | `safeReturnTo(raw: string \| null \| undefined): string`. Returns `raw` only if it starts with `/` and not `//` or `/\`. Otherwise returns `"/"`. |

## Data (exact endpoints and fields)

| Endpoint | Auth | Returns (`data`) | Used by |
|---|---|---|---|
| `GET /api/me` | session | `{ user: { id, name, email, image, emailVerified, isSuperAdmin }, roles: { key, name }[] }` | `useMe`, `getServerMe`, navbar, verify banner, admin guard |
| `GET /api/me/permissions` | session | `{ isSuperAdmin: boolean, permissions: PermissionKey[] }` | `usePermissions`, `<Can>` |
| `/api/auth/*` (Better Auth) | — | handled by `authClient` | auth pages |

**Response DTO types** (S0 Task 2 puts these in `packages/shared/src/dto.ts` with exactly these names and fields; `lib/api-types.ts` re-exports them):

```ts
export type Me = { user: { id: string; name: string; email: string; image: string | null; emailVerified: boolean; isSuperAdmin: boolean }; roles: { key: string; name: string }[] };
export type Permissions = { isSuperAdmin: boolean; permissions: PermissionKey[] };
// apps/api/src/features/reviews/service.ts
export type ReviewDto = { id: string; rating: number; body: string | null; createdAt: string; updatedAt: string; user: { id: string; name: string; image: string | null } };
// apps/api/src/features/library/service.ts
export type LibraryItemDto = { book: BookCard; addedAt: string; available: boolean };
// prisma Bookmark row, apps/api/src/features/bookmarks/service.ts
export type Bookmark = { id: string; userId: string; bookId: string; chapterId: string; positionSec: number; note: string | null; createdAt: string };
// prisma Progress row, apps/api/src/features/progress/service.ts
export type ProgressRow = { id: string; userId: string; bookId: string; chapterId: string; positionSec: number; completedAt: string | null; updatedAt: string };
export type StreamUrl = { url: string; expiresAt: string | null };
export type Genre = { id: string; name: string; slug: string; bookCount: number };
export type HomeData = { continueListening: ProgressItem[]; newReleases: BookCard[]; topRated: BookCard[]; genreRows: { genre: { id: string; name: string; slug: string }; books: BookCard[] }[] };
// apps/api/src/features/admin-books/service.ts (toAdminBook)
export type AdminChapter = { id: string; bookId: string; title: string; order: number; audioKey: string | null; externalAudioUrl: string | null; durationSec: number };
export type AdminBook = { id: string; slug: string; title: string; authorName: string; narrator: string | null; description: string | null; language: string; publishedYear: number | null; coverKey: string | null; coverUrl: string | null; totalDurationSec: number; ownerId: string; owner: { id: string; name: string }; source: BookSource; sourceExternalId: string | null; status: BookStatus; accessLevel: AccessLevel; ratingAvg: number; ratingCount: number; createdAt: string; updatedAt: string; genres: { id: string; name: string; slug: string }[]; chapters: AdminChapter[] };
export type AdminBookListItem = Omit<AdminBook, "chapters" | "genres" | "owner"> & { chapterCount: number };
// apps/api/src/features/admin-users/service.ts
export type AdminUser = { id: string; name: string; email: string; image: string | null; emailVerified: boolean; isSuperAdmin: boolean; bannedAt: string | null; createdAt: string; roles: { id: string; key: string; name: string }[] };
// apps/api/src/features/admin-roles/service.ts
export type AdminRole = { id: string; key: string; name: string; isSystem: boolean; permissionKeys: PermissionKey[]; userCount: number };
export type PermissionInfo = { key: PermissionKey; description: string };
// apps/api/src/features/imports/librivox.ts + prisma ImportJob
export type LibrivoxSearchResult = { externalId: string; title: string; authors: string; language: string; totalTimeSecs: number; sectionCount: number; alreadyImported: boolean };
export type ImportJob = { id: string; source: BookSource; externalId: string; title: string | null; status: ImportStatus; copyToStorage: boolean; error: string | null; bookId: string | null; createdById: string; createdAt: string; updatedAt: string };
export type PresignResult = { key: string; uploadUrl: string; expiresAt: string };
```

`BookCard`, `BookDetail`, `ProgressItem`, `Paginated`, `PermissionKey`, `BookStatus`, `AccessLevel`, `BookSource` and `ImportStatus` come from `@audiobook/shared`. Import only **types and zod schemas** from it in client code. `encodeCursor` and `decodeCursor` use Node's `Buffer` and must not be called in the browser.

`GET /api/library` returns a union, so consumers narrow it per shelf: `shelf=saved` returns `Paginated<LibraryItemDto>`, while `shelf=in_progress` and `shelf=finished` return `Paginated<ProgressItem>`.

**Query keys (`qk`).** Feature docs must use these, so invalidation works across pieces:

| Key | Shape |
|---|---|
| `qk.me` | `["me"]` |
| `qk.permissions` | `["me","permissions"]` |
| `qk.home` | `["home"]` |
| `qk.books.list(params)` | `["books","list",params]` |
| `qk.books.detail(slug)` | `["books","detail",slug]` |
| `qk.genres(all)` | `["genres",{all}]` |
| `qk.progress.book(bookId)` | `["progress",bookId]` |
| `qk.progress.list(status)` | `["progress","list",status]` |
| `qk.library.shelf(shelf)` | `["library",shelf]` |
| `qk.library.saved(bookId)` | `["library","saved",bookId]` |
| `qk.bookmarks(bookId)` | `["bookmarks",bookId]` |
| `qk.reviews.list(bookId)` | `["reviews",bookId]` |
| `qk.reviews.mine(bookId)` | `["reviews","mine",bookId]` |
| `qk.admin.books.list(params)` | `["admin","books",params]` |
| `qk.admin.books.detail(id)` | `["admin","book",id]` |
| `qk.admin.users.list(q)` | `["admin","users",q]` |
| `qk.admin.users.detail(id)` | `["admin","user",id]` |
| `qk.admin.roles` | `["admin","roles"]` |
| `qk.admin.permissions` | `["admin","permissions"]` |
| `qk.admin.imports.list` | `["admin","imports"]` |
| `qk.admin.librivox(q)` | `["admin","librivox",q]` |

## Behaviour

- **Unwrapping:**
  - `ok` response → return `json.data as T`.
  - Otherwise throw `new ApiError(json.message ?? "Something went wrong", res.status, json.code)`.
  - Body isn't JSON → `ApiError("Something went wrong", status)`.
  - `fetch` itself rejects (network) → `ApiError("You seem to be offline. Check your connection and try again.", 0)`.
- **Query defaults:**
  - `staleTime: 30_000`, `refetchOnWindowFocus: false`.
  - `retry`: up to 2 times only when `status === 0 || status >= 500`. Never on 4xx.
- **Global error handling** (`QueryCache` and `MutationCache` `onError`):
  - `code === "BANNED"` → `applyIdentity(qc, null)` at once, then `authClient.signOut()`, toast **Your account has been suspended.**, `router.replace("/sign-in")` and `router.refresh()`. This runs once per ban burst.
  - a plain 401 while `me` is a user (the session expired, or a ban deleted it) → `qk.me` is read again, once per burst. When it is `null`, the previous user's data is purged. Not for `["me", …]` (no loop), not for `["progress", …]` queries and mutations (S6), and not while a sign-out or a ban is already leaving the page (`lib/session-end.ts`). Pages that need a user (`/admin/*`, `/library`) then call `router.refresh()`, so their server part redirects to sign-in with `returnTo` (`useSignedOutRedirect`).
  - Mutations → toast the `ApiError.message`, unless the mutation sets `meta: { toast: false }` (forms that show errors inline).
  - Queries don't toast. Pages render `SectionError` instead.
- **Identity changes.** Invalidating is not enough when the user changes: the previous user's data would stay readable until each refetch lands. So every change of user purges first. The app changes it on purpose through `applyIdentity` and `adoptSession`; `watchIdentity` catches the rest:
  - `applyIdentity(qc, me: Me | null)`: cancels every fetch in flight, drops the whole query cache (queries with a mounted observer are reset, so nothing keeps showing the old data), runs the `onIdentityChange` resets, then sets `qk.me`. With a user, mounted queries refetch. With `null` nothing refetches, so the caller must navigate away. Used by sign-out, the ban handler and a successful password reset (the API ends every session of the user on a reset).
  - `adoptSession(qc): Promise<Me | null>`: for sign-in, sign-up and email verification, once the API has set the new cookie. It purges first, then fetches `me` and applies it. If that fetch fails it rejects, and nobody's data is on screen.
  - `watchIdentity(qc)`: called once by `makeQueryClient`. A plain refetch of `qk.me` can return someone else: signed in, signed out, or another account in a second tab. When `me` arrives with a different user id than before (to and from `null` included), it purges the same way, keeps the new `me` and refetches the mounted queries. The first `me`, and the same user with changed details, purge nothing. A Play press waiting on that refetch goes on when the tab was signed out before (there is no previous user), and is dropped otherwise (S6).
  - `onIdentityChange(reset)`: registers a reset for user state kept outside the query cache (a module-level store or `Set`). It receives `{ signedInElsewhere }`, true when `watchIdentity` found a user in a signed-out tab. The player and the sign-up gate use it. New module-level user state must too.
- **Prefetched user data** goes through `HydrationBoundary`, never `initialData`: a mounted query with `initialData` would seed the old user's data again after a purge.
- **Back/forward cache:** when the browser restores a page from it, `QueryProvider` checks `me` and reloads the page if the user is no longer the one it shows.
- **Server components:**
  - `getServerMe()` is the only way a server component learns who is signed in.
  - It is used in P1 (landing vs home) and S7 (admin guard).
  - It never throws. Network failure → `null`, and the page renders its signed-out variant.

## States

| State | Handling |
|---|---|
| Loading | `usePermissions().isLoading` is true until both queries settle. `<Can>` renders nothing (or `fallback`) while loading. |
| Error | See the behaviour above. `SectionError` uses `error.message`. |
| Signed out | `useMe()` → `null`. `usePermissions().can()` → `false`. |
| Success | Not visible. |

## Done when

1. Vitest:
   - `unwrap` returns `data` on 200 and throws `ApiError` with `status`, `message` and `code` on 403.
   - `safeReturnTo` rejects `//evil.com`, `/\evil`, `https://x` and `""`, and accepts `/books/moby-dick?x=1`.
   - `usePermissions().can` returns true for a super admin with no permissions.
   - `<Can perm="book:publish">` hides its children for a listener.
   - A `BANNED` error from any query triggers `signOut` once.
   - After `applyIdentity`, the previous user's permissions and bookmarks are gone from the cache and from mounted components, and a late response does not bring them back.
   - A refetch of `me` that returns another user, or `null`, purges once and does not loop.
   - A failed `me` fetch in `adoptSession` leaves nobody's data on screen.
2. Typecheck: `client.api.books[":slug"].$get({ param: { slug } })` typechecks in `apps/web`, and an invalid param name fails `tsc`. This proves `AppType` resolves across packages.
3. With the API running, a throwaway check in `/dev/design` (removed before merge) shows `useMe()` returning `null` signed out and the user after signing in through `authClient` in the browser console.

## Open questions

Index questions 1 (response types), 2 (DTOs in shared), 4 (Google flag) and 5 (email brand) all touch this piece. The plan works under the current answers: web-side types, an env flag, and renaming emails to Earmark.
