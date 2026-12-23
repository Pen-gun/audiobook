# Earmark web app: doc index

Start here. The frontend (`apps/web`) is split into **shared pieces** and **pages**. Each piece has:

- a **design doc** in `docs/superpowers/specs/frontend/{shared,pages,admin}/`: purpose, audience, wireframes, copy, data, states, and the "done" checks
- a **plan** in `docs/superpowers/plans/frontend/` with the same file name: tasks, files, interfaces, tests, commands

A builder needs only: **that piece's design doc + its plan + the design system + the shared docs it links to.** Nothing else.

## Read first, always

| Doc | What it fixes |
|---|---|
| [Design system](2026-12-24-design-system.md) | Tokens, type, spacing, components, states, motion, accessibility, copy voice. Every page follows it. |
| [Research](2026-12-24-competitor-research.md) | Background only. Pattern ids (P1–P15) are cited in page docs. |
| [Platform spec](../2026-12-22-audiobook-platform-design.md) | Product scope (phase 1) and access rules. Read it only when a doc points you to a section. |

## Pieces and build order

A piece can start once everything in its "Needs" column is merged. Pieces in the same wave can be built in parallel.

| Wave | Id | Piece | Route(s) | Needs |
|---|---|---|---|---|
| 0 | S0 | API prep: typed responses, shared DTOs, import title (plan only: [s0-api-prep](../../plans/frontend/s0-api-prep.md)) | — | — |
| 1 | S1 | [Foundation: scaffold, theme, UI kit, test tooling](shared/s1-foundation.md) | `/dev/design` | — |
| 2 | S2 | [API, auth and permissions client](shared/s2-api-auth.md) | — | S1 |
| 3 | S3 | [Layouts, error pages, sign-up gate](shared/s3-layout.md) | route groups, `not-found`, `error` | S2 |
| 4 | S4 | [Navbar](shared/s4-navbar.md) | all `(main)` pages | S3 |
| 4 | S5 | [Footer](shared/s5-footer.md) | all `(main)` pages | S3 |
| 4 | S6 | [Player](shared/s6-player.md) | global bar in `(main)` | S3 |
| 4 | P5–P9 | [Sign in](pages/p5-sign-in.md), [Sign up](pages/p6-sign-up.md), [Verify email](pages/p7-verify-email.md), [Forgot password](pages/p8-forgot-password.md), [Reset password](pages/p9-reset-password.md) | `/sign-in` … | S3 |
| 5 | P1 | [Home and landing](pages/p1-home.md) | `/` | S4, S5, S6 |
| 5 | P2 | [Browse and search](pages/p2-browse.md) | `/browse` | S4, S5 |
| 5 | P3 | [Book page](pages/p3-book.md) | `/books/[slug]` | S4, S5, S6 |
| 6 | P4 | [Library](pages/p4-library.md) | `/library` | P2 (grid, load more), P3 (library toggle) |
| 4 | S7 | [Admin shell](shared/s7-admin-shell.md) | `/admin` layout | S3 |
| 5 | A1 | [Admin: books list](admin/a1-books-list.md) | `/admin/books` | S7 |
| 6 | A2 | [Admin: book editor](admin/a2-book-editor.md) | `/admin/books/new`, `/admin/books/[id]` | A1 |
| 7 | A3 | [Admin: chapter manager](admin/a3-chapters.md) | section of `/admin/books/[id]` | A2 |
| 5 | A4 | [Admin: LibriVox imports](admin/a4-imports.md) | `/admin/imports` | S7 |
| 5 | A5 | [Admin: users](admin/a5-users.md) | `/admin/users` | S7 |
| 6 | A6 | [Admin: roles](admin/a6-roles.md) | `/admin/roles` | A5 (`useAdminRoles`) |
| 8 | A7 | [Admin: genres](admin/a7-genres.md) | `/admin/genres` | A3 (`InlineTitleEdit` refactor), P2 (`useGenres`) |

## Global frontend constraints

These apply to every plan. Each plan repeats the lines that matter most to it.

- **Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4, shadcn/ui, TanStack Query v5, `nuqs` (URL state), `sonner` (toasts), `next-themes`, `lucide-react`, Zustand (player only), React Hook Form + zod (zod 4, schemas from `@audiobook/shared`), `better-auth/react`, `hono/client`.
- **Workspace:** the app is `apps/web` (package `@audiobook/web`), dev server on **port 3001**. The import alias `@/` maps to `apps/web/`.
- **API:** base URL from `NEXT_PUBLIC_API_URL` (default `http://localhost:3000`). Every request is sent with `credentials: "include"`. All calls go through `lib/rpc.ts` (S2). No other file calls `fetch` on the API directly, except the player's `keepalive` progress save, which S2 also provides.
- **Response envelope (from the API):**
  - Success: `{ statusCode, data, message, success: true }`. The payload is inside `data`.
  - Error: `{ statusCode, data: null, success: false, message, errors, code? }`.
  - Unwrap through S2's `unwrap()` and never read `res.json()` directly.
- **Design:** only tokens and components from the design system. Copy follows design system §12. Every page has exactly one `<h1>` and implements the states in design system §9.
- **Permissions:** the UI checks permissions, never role names (`usePermissions().can("book:publish")`). A super admin passes every check. The API is the real gate. The UI only hides what would fail.
- **Tests:**
  - Vitest + Testing Library + jsdom for units and components. MSW mocks the API there, through the helpers in `test/msw` (S1).
  - Playwright for end-to-end flows, run against the real API, which is seeded with `SEED_DEMO=1`.
  - Commands: `pnpm --filter @audiobook/web test` and `pnpm --filter @audiobook/web test:e2e`.
- **Commits:** one per task, conventional style (`feat(web): …`), ending with the session's Co-Authored-By line.

## Decisions (2026-12-24)

The user accepted every recommendation below ("Sub agent with your suggestion"):

| # | Decision | Where it's built |
|---|---|---|
| 1 | Make `apiJson`/`ApiResponse` generic so `hc<AppType>` infers response `data` | [S0](../../plans/frontend/s0-api-prep.md) Task 1 |
| 2 | Move the response DTOs into `packages/shared/src/dto.ts`; the web imports them from `@audiobook/shared` | S0 Task 2 |
| 3 | Fixed language list in `apps/web/lib/languages.ts` | P2 |
| 4 | `NEXT_PUBLIC_GOOGLE_AUTH=1` shows the Google button | S2, P5 |
| 5 | Rename the emails to Earmark | S2 Task 4 |
| 6 | Store the LibriVox title on `ImportJob` (nullable, filled when the worker fetches the book) | S0 Task 3 |
| 7 | Accept abandoned uploads for now | — |

S0 runs before S1. It changes only the API and `packages/shared`.

## Open questions (as asked; all decided above)

1. **Response types are lost (found 2026-12-24).**
   - **Problem:** `apiJson()` in `apps/api/src/lib/apiHelper/api-response.ts` builds `new ApiResponse(statusCode, extractSuccessData(body))`, and `extractSuccessData` returns `Record<string, unknown> | null`. I checked with `tsc`: `hc<AppType>` infers every success body's `data` as `{ [x: string]: JSONValue } | null`. Request params, query and json bodies are still typed. Responses are not. The platform spec lists "types that drift from the API because the typed client is lost" as an anti-goal.
   - **Options:**
     - (a) Make `apiJson` and `ApiResponse` generic so `data` is typed as `Omit<TBody, "success">`. This is a small API-only change, and I recommend it.
     - (b) The web declares response types itself.
   - **What the docs do for now:** they work with either. Hooks name their return type explicitly using the DTO types listed in S2. With (a), `unwrap()` checks those types against the inferred ones.
2. **Several response DTOs live only inside API services.** These are `ReviewDto`, `LibraryItemDto`, `AdminBook`, `AdminUser`, `AdminRole`, `LibrivoxSearchResult`, the bookmark and progress rows, and the `/api/me` body.
   - I recommend moving them into `packages/shared/src/dto.ts` (API refactor, no behaviour change).
   - Until then, S2 mirrors them in `apps/web/lib/api-types.ts` with a header comment naming the API source of each.
3. **No endpoint lists the catalogue's languages.**
   - Browse needs a language filter, but `GET /api/books` only accepts `language`. No endpoint returns which languages exist.
   - P2 uses a fixed list in `apps/web/lib/languages.ts`: English, German, French, Spanish, Italian, Portuguese, Dutch. Those are LibriVox's largest languages, and the codes match `Book.language` (`en`, `de`, …).
   - Alternative: add `GET /api/books/languages`.
4. **The web can't tell whether Google sign-in is configured.**
   - The API only enables Google when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, and exposes no flag.
   - The docs use a web env var, `NEXT_PUBLIC_GOOGLE_AUTH=1`, to show the Google button. Both sides must be configured together.
5. **Emails say "Audiobook".** Renaming them to "Earmark" is a one-line change in `apps/api/src/lib/authHelper/auth.ts`. It is included as a task in S2's plan. Say no if you want the API untouched.
6. **Import jobs have no title** (A4). `ImportJob` stores only the LibriVox id, so Recent imports shows `#4711` until the job is done, plus the remembered title for jobs started in the same browser session. I recommend the API saving the title on the job (one nullable column).
7. **Abandoned uploads stay in storage** (A2, A3). If an admin cancels an upload, or uploads a cover and then doesn't save, the object is never removed. There's no endpoint to delete an unused upload. My call: accept it for now, and add a bucket lifecycle rule or a cleanup job later.

### Smaller questions noted in page docs (my calls, no answer needed unless you disagree)

- P1: `ProgressItem` has no fraction listened, so Continue listening tiles show no progress bar. Their play button reads "Resume {title}".
- P2: the API returns no total count, so Browse doesn't say "312 results".
- S5: there are no terms or privacy pages, so the footer doesn't link to any.
