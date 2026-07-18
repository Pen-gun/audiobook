# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY prisma ./prisma
COPY . .

# `prisma generate` only needs a syntactically valid URL, not a live database.
RUN DATABASE_URL=postgresql://placeholder npx prisma generate
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000

# Full node_modules: the entrypoint runs `prisma migrate deploy` (dev dep) and
# the bundle keeps @prisma/client runtime + pg external.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
COPY entrypoint.sh ./
RUN chmod +x entrypoint.sh && chown -R node:node /app
USER node

EXPOSE 3000
CMD ["./entrypoint.sh"]
