# Audiobook

An audiobook platform: a Hono REST API (Better Auth, Prisma 7, PostgreSQL, S3-compatible storage) in a pnpm + Turborepo monorepo.

## Layout

| Path | What it is |
| --- | --- |
| `apps/api` | Hono 4 API, Prisma schema + migrations, seed script, tests |
| `packages/shared` | `@audiobook/shared` - zod schemas, permission keys and DTO types shared by the API and clients |
| `packages/tsconfig` | Shared TypeScript configs |
| `apps/web` | Next.js web app (port 3001) |
| `docker-compose.yml` | Local development: Postgres, SeaweedFS (S3) and the API container |
| `docker-compose.prod.yml` | Production on one server, with HTTPS: see [docs/deployment.md](docs/deployment.md) |

## Prerequisites

- Node.js 22
- pnpm 11 (`corepack enable`)
- Docker (for Postgres and SeaweedFS)

## Getting started

From a fresh clone, in this order:

```bash
pnpm install                                # also runs `prisma generate` for apps/api (no database needed)
cp apps/api/.env.example apps/api/.env      # then edit the values
docker compose up -d database seaweedfs seaweedfs-init
pnpm --filter @audiobook/api exec prisma migrate deploy
pnpm --filter @audiobook/api db:seed        # creates roles, the super admin and demo books
pnpm dev                                    # builds @audiobook/shared first; API on http://localhost:3000
```

`pnpm typecheck`, `pnpm test` and `pnpm build` also build `@audiobook/shared` first (Turborepo `^build`). If you change `prisma/schema.prisma`, re-run `pnpm --filter @audiobook/api prisma:generate`.

Root scripts (run through Turborepo):

| Command | Does |
| --- | --- |
| `pnpm dev` | Start every app in watch mode (the API uses `tsx watch`) |
| `pnpm build` | Typecheck and bundle |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm test` | Run all test suites (the API tests need Postgres up) |

Per-package scripts live in each `package.json`, e.g. `pnpm --filter @audiobook/api prisma:studio`.

## Environment

All variables are in `apps/api/.env.example`. Copy it to `apps/api/.env`.

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string used by Prisma. Use host `database` inside Docker, `localhost` outside |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | yes (compose) | Credentials for the Postgres container; also put them in a root `.env` for compose interpolation |
| `BETTER_AUTH_SECRET` | yes | Secret that signs sessions/tokens; generate 32 random bytes |
| `BETTER_AUTH_URL` | yes | Public base URL of the API, e.g. `http://localhost:3000` |
| `PORT` | no | Port the server listens on (default `3000`) |
| `TRUSTED_ORIGINS` | yes | Comma-separated browser origins allowed for CORS and credentialed auth |
| `WEB_URL` | yes | Web app origin (CORS, links in emails) |
| `EMAIL_FROM` | no | Sender address (default `Earmark <onboarding@resend.dev>`) |
| `RESEND_API_KEY` | production | Resend API key. Required when `NODE_ENV=production` (including the compose API container), so reset/verify links are never only in logs. Outside production, when unset, emails are printed to the console |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Google sign-in; enabled only when both are set (redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google`) |
| `COOKIE_DOMAIN` | no | Shared parent domain for session cookies across subdomains; leave unset locally |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | seed only | Credentials of the super admin created by the seed script |
| `SEED_DEMO` | seed only | Demo books are seeded unless `NODE_ENV=production`; set `SEED_DEMO=1` to seed them in production too |
| `S3_ENDPOINT` | no | S3 endpoint; unset for AWS S3 (`http://localhost:8333` for local SeaweedFS) |
| `S3_REGION` | yes | S3 region (`us-east-1` locally) |
| `S3_BUCKET` | yes | Bucket name (`audiobook`) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | yes | S3 credentials |
| `S3_FORCE_PATH_STYLE` | no | `true` for SeaweedFS/MinIO-style path addressing |
| `S3_PRESIGN_ENDPOINT` | no | Browser-facing S3 endpoint used only to sign presigned URLs (stream, upload). Defaults to `S3_ENDPOINT`. Compose sets `http://localhost:8333` because the API container reaches SeaweedFS as `seaweedfs:8333` |
| `S3_PUBLIC_BASE_URL` | yes | Public base URL for `covers/` objects; audio is only served via presigned URLs |
| `TRUSTED_PROXY_HEADERS` | no | Comma list of headers Better Auth reads the client IP from, in order (e.g. `cf-connecting-ip`, `x-forwarded-for`). List only headers your proxy sets. Default `x-forwarded-for`, trusted only when it holds a single address |
| `TRUSTED_PROXIES` | no | Comma list of reverse-proxy IPs/CIDRs, so a multi-hop `x-forwarded-for` chain resolves to the first untrusted address |

## Local services

| Service | Port | Notes |
| --- | --- | --- |
| PostgreSQL 15 | 5432 | database `audiobook` |
| SeaweedFS S3 | 8333 | S3 API only; there is no web console |
| API | 3000 | `GET /api/health` (liveness), `GET /api/ready` (database check) |

`docker compose up --build -d` runs the whole stack including the API container. The one-shot `migrate` container applies migrations (`prisma migrate deploy`) first.

## Database: reset and seed

The seed script creates the system roles and the super admin from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`. The super admin can only be created this way; no route can grant or clear it. It is safe to re-run: roles, permissions, genres and the super admin are upserted, and each demo book is created only if no book has its slug yet (existing books and listeners' progress, reviews and library entries are never touched).

```bash
pnpm --filter @audiobook/api exec prisma migrate reset --force
pnpm --filter @audiobook/api db:seed
```

`migrate reset` drops all data. Prisma refuses to run it non-interactively when it detects an AI agent and asks for explicit confirmation; run it yourself in a terminal.

### Migrations: no upgrade path from the old init

The migration history was restarted: `20261222130000_init` replaced the earlier `20260707183008_init`. A database that already applied `20260707183008_init` can't be upgraded: `migrate deploy` fails (the tables already exist) and the API container never starts. Reset such a database (drop it, or `prisma migrate reset`, which deletes all data) and re-run migrations and the seed. There is no data-conversion migration.

## Auth rate limiting and client IPs

Better Auth rate-limits sign-in, sign-up and password reset per client IP. It reads the IP from `x-forwarded-for` by default and, in production, ignores it when the header holds more than one address. If it can't resolve an IP, every request shares one bucket, so a few requests from anyone can throttle sign-in for everybody. Behind a reverse proxy, set `TRUSTED_PROXY_HEADERS` to a header your proxy overwrites (e.g. `cf-connecting-ip`, `x-real-ip`) and/or `TRUSTED_PROXIES` to your proxies' addresses. The API logs a warning at startup when `NODE_ENV=production` and neither is set. The API must not be reachable directly by clients when you trust a forwarded header, or they can spoof it.

## Logs

The API writes JSON lines to stdout: one `http.request` line per request (method, path without the query string, status, duration, request id), `http.error` with the stack for unhandled errors, one line per admin mutation (`user.banned`, `user.unbanned`, `user.roles_set`, `role.created|updated|deleted`, `book.status_changed`, `book.deleted`, `chapter.deleted`, each with `actorId` and `targetId`), and `import.started|succeeded|failed|cover_skipped` from the import worker. Every response carries an `X-Request-Id` header; a client may send its own.

## API docs

Swagger UI: http://localhost:3000/api/docs. The raw OpenAPI 3.1 document is at http://localhost:3000/api/openapi.json. Each operation lists its auth requirement and the permission it needs; request schemas are generated from the shared zod schemas.

## Authorisation model

Code checks permissions, never role names. Roles are editable bundles of permission keys; the `Listener` role is a system role (cannot be deleted or renamed). Baseline listening actions (stream, progress, bookmarks, library, own review) need only a signed-in, non-banned user.
