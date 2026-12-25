# syntax=docker/dockerfile:1
# One file for every image, so packages are installed once. Targets:
#   api      the REST API (also runs the seed: node dist/seed.js)
#   migrate  applies database migrations, then exits
#   web      the Next.js app
# The final images hold only built files, no workspace node_modules.

FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.9.0 --activate
WORKDIR /app

FROM base AS deps
# Only what the install reads, so it stays cached until a dependency changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/prisma.config.ts ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/tsconfig/package.json ./packages/tsconfig/
# The api's postinstall runs `prisma generate`, which reads the schema (no database).
COPY apps/api/prisma/schema.prisma ./apps/api/prisma/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

FROM deps AS api-builder
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter @audiobook/shared build && pnpm --filter @audiobook/api build
# The migrate image installs the same Prisma version as the lockfile.
RUN node -p "require('./apps/api/node_modules/prisma/package.json').version" > prisma-version

# Builds on the api stage because the web app uses the API's types.
FROM api-builder AS web-builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web ./apps/web
# NEXT_PUBLIC_* values are baked into the browser bundle: rebuild after changing them.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_COVER_HOST
ARG NEXT_PUBLIC_GOOGLE_AUTH=0
# 1 when the cover host resolves to a private address inside the container network.
ARG COVER_HOST_IS_PRIVATE=0
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_COVER_HOST=$NEXT_PUBLIC_COVER_HOST \
    NEXT_PUBLIC_GOOGLE_AUTH=$NEXT_PUBLIC_GOOGLE_AUTH \
    COVER_HOST_IS_PRIVATE=$COVER_HOST_IS_PRIVATE \
    NEXT_STANDALONE=1
# Without these the app would silently point at localhost.
RUN test -n "$NEXT_PUBLIC_API_URL" && test -n "$NEXT_PUBLIC_COVER_HOST"
RUN --mount=type=cache,id=next,target=/app/apps/web/.next/cache \
    pnpm --filter @audiobook/web build

FROM node:22-alpine AS migrate
WORKDIR /app
COPY --from=api-builder /app/prisma-version ./
RUN npm install --no-audit --no-fund --omit=optional "prisma@$(cat prisma-version)" dotenv@17 && npm cache clean --force
COPY apps/api/prisma.config.ts ./
COPY apps/api/prisma/schema.prisma ./prisma/
COPY apps/api/prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:22-alpine AS api
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=api-builder /app/apps/api/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]

FROM node:22-alpine AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3001
WORKDIR /app
COPY --from=web-builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3001
CMD ["node", "apps/web/server.js"]
