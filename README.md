# Audiobook

An audiobook platform: a Hono REST API (Better Auth, Prisma 7, PostgreSQL, S3-compatible storage) in a pnpm + Turborepo monorepo.

## Layout

| Path | What it is |
| --- | --- |
| `apps/api` | Hono 4 API, Prisma schema + migrations, seed script, tests |
| `packages/shared` | `@audiobook/shared` - zod schemas, permission keys and DTO types shared by the API and clients |
| `packages/tsconfig` | Shared TypeScript configs |
| `apps/web` | Web app (coming next) |
| `docker-compose.yml` | Postgres, SeaweedFS (S3) and the API container |

## Prerequisites

- Node.js 22
- pnpm 11 (`corepack enable`)
- Docker (for Postgres and SeaweedFS)

## Getting started

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # then edit the values
docker compose up -d database seaweedfs seaweedfs-init
pnpm --filter @audiobook/api exec prisma migrate deploy
pnpm --filter @audiobook/api db:seed        # creates roles + the super admin
pnpm dev                                    # API on http://localhost:3000
```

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
| `EMAIL_FROM` | no | Sender address (default `Audiobook <onboarding@resend.dev>`) |
| `RESEND_API_KEY` | no | Resend API key; when unset, verification/reset emails are logged to the console |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Google sign-in; enabled only when both are set (redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google`) |
| `COOKIE_DOMAIN` | no | Shared parent domain for session cookies across subdomains; leave unset locally |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | seed only | Credentials of the super admin created by the seed script |
| `S3_ENDPOINT` | no | S3 endpoint; unset for AWS S3 (`http://localhost:8333` for local SeaweedFS) |
| `S3_REGION` | yes | S3 region (`us-east-1` locally) |
| `S3_BUCKET` | yes | Bucket name (`audiobook`) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | yes | S3 credentials |
| `S3_FORCE_PATH_STYLE` | no | `true` for SeaweedFS/MinIO-style path addressing |
| `S3_PUBLIC_BASE_URL` | yes | Public base URL for `covers/` objects; audio is only served via presigned URLs |

## Local services

| Service | Port | Notes |
| --- | --- | --- |
| PostgreSQL 15 | 5432 | database `audiobook` |
| SeaweedFS S3 | 8333 | S3 API only; there is no web console |
| API | 3000 | `GET /api/health` (liveness), `GET /api/ready` (database check) |

`docker compose up --build -d` runs the whole stack including the API container, which applies migrations (`prisma migrate deploy`) on start.

## Database: reset and seed

The seed script creates the system roles and the super admin from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`. The super admin can only be created this way; no route can grant or clear it.

```bash
pnpm --filter @audiobook/api exec prisma migrate reset --force
pnpm --filter @audiobook/api db:seed
```

`migrate reset` drops all data. Prisma refuses to run it non-interactively when it detects an AI agent and asks for explicit confirmation; run it yourself in a terminal.

## API docs

Swagger UI: http://localhost:3000/api/docs. The raw OpenAPI 3.1 document is at http://localhost:3000/api/openapi.json. Each operation lists its auth requirement and the permission it needs; request schemas are generated from the shared zod schemas.

## Authorisation model

Code checks permissions, never role names. Roles are editable bundles of permission keys; the `Listener` role is a system role (cannot be deleted or renamed). Baseline listening actions (stream, progress, bookmarks, library, own review) need only a signed-in, non-banned user.
