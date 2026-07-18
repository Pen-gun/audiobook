# syntax=docker/dockerfile:1

# ── base ──────────────────────────────────────────────────────────────────────
FROM node:22-alpine AS base
WORKDIR /app

# ── deps: install all dependencies (dev included — the app runs via tsx) ───────
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ── builder: generate the Prisma client ───────────────────────────────────────
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `prisma generate` only needs a syntactically valid URL, not a live database.
RUN DATABASE_URL=postgresql://placeholder npx prisma generate

# ── runner ────────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/generated ./generated
COPY package.json tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
COPY entrypoint.sh ./
RUN chmod +x entrypoint.sh && chown -R node:node /app
USER node

EXPOSE 3000
CMD ["./entrypoint.sh"]
