# syntax=docker/dockerfile:1
# Build context is the monorepo root (see docker-compose.yml).

FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.9.0 --activate
WORKDIR /app

# Prune the workspace down to @audiobook/api and its internal dependencies.
FROM base AS pruner
RUN npm install -g turbo@^2.11.17
COPY . .
RUN turbo prune @audiobook/api --docker

FROM base AS builder
# Install dependencies first (cached unless manifests/lockfile change).
COPY --from=pruner /app/out/json/ .
# The api's postinstall runs `prisma generate`, which needs the schema and config
# (no database).
COPY --from=pruner /app/out/full/apps/api/prisma ./apps/api/prisma
COPY --from=pruner /app/out/full/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
RUN pnpm turbo build --filter=@audiobook/api

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app

# Keep the installed workspace: the entrypoint runs `prisma migrate deploy`
# (dev dependency) and the bundle keeps @prisma/client runtime + pg external.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api ./apps/api
RUN chmod +x apps/api/entrypoint.sh && chown -R node:node /app
USER node

WORKDIR /app/apps/api
EXPOSE 3000
CMD ["./entrypoint.sh"]
