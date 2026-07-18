# Audiobook Backend

Backend for the Audiobook app. It is a standalone Hono REST API powered by Better Auth, Prisma, and PostgreSQL.

## Project Structure

- `backend/` contains the API server, Prisma schema, seed script, and generated client.
- `docker-compose.yml` runs the backend and PostgreSQL together for local development.

## Requirements

- Node.js 18+ or newer
- PostgreSQL 15+ if you are not using Docker Compose

## Setup

1. Install dependencies inside `backend/`.
2. Copy `backend/.env.example` to `backend/.env` and fill in the values.
3. Generate Prisma artifacts and apply the database migration.
4. Start the API.

Example:

```bash
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

## Docker Compose

To run the API and database together:

```bash
docker compose up --build
```

The compose file maps the API to `http://localhost:3000` and PostgreSQL to `localhost:5432`.

## Scripts

Available in `backend/package.json`:

- `npm run dev` - start the API in watch mode
- `npm run typecheck` - type-check the project
- `npm run build` - type-check and bundle the API to `dist/`
- `npm run start` - run the built API from `dist/`
- `npm run prisma:migrate` - create and apply a Prisma migration
- `npm run prisma:generate` - generate Prisma client code
- `npm run prisma:studio` - open Prisma Studio
- `npm run db:seed` - seed the database
- `npm run auth:generate` - generate Better Auth artifacts

## Environment Variables

The API expects the following values in `backend/.env`:

- `DATABASE_URL`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`
- `PORT`
- `TRUSTED_ORIGINS` - comma-separated browser origins allowed for CORS/auth

## API Endpoints

All routes live under `/api` (same structure as sajilopasal). Interactive docs:
`GET /api/docs` (Swagger UI) — raw spec at `GET /api/openapi.json`.

- `GET /api/health` - health check
- `GET /api/books` - list books with chapters
- `GET /api/books/:id` - fetch a single book
- `GET /api/chapters/:id` - fetch a single chapter
- `GET /api/progress/:bookId` - fetch the current user's progress
- `PUT /api/progress/:bookId` - upsert the current user's progress
- `/api/auth/*` - Better Auth routes

JSON responses use a consistent envelope: success returns
`{ statusCode, data, message, success: true }`; errors return
`{ statusCode, data: null, message, success: false, errors }`.

## Notes

- `progress` routes require an authenticated Better Auth session.
- Prisma schema and seed files live in `backend/prisma/`.