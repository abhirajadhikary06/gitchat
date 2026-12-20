# ---- Build stage ----
FROM node:20-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

# Copy workspace manifests first for layer caching
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/config/package.json ./packages/config/
COPY apps/server/package.json ./apps/server/

RUN pnpm install --frozen-lockfile --filter @gitchat/server...

# Copy source files
COPY packages/shared ./packages/shared
COPY packages/config ./packages/config
COPY apps/server ./apps/server

# Build shared packages, generate Prisma client, build NestJS server
RUN pnpm --filter @gitchat/shared build \
 && pnpm --filter @gitchat/config build \
 && pnpm --filter @gitchat/server exec prisma generate \
 && pnpm --filter @gitchat/server build

# ---- Runtime stage ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app ./

WORKDIR /app/apps/server
EXPOSE 3001

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
