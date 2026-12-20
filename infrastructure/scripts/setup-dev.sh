#!/usr/bin/env bash
set -euo pipefail

echo "==> GitChat development setup"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required. Install via: corepack enable && corepack prepare pnpm@9.15.0 --activate"
  exit 1
fi

echo "==> Installing dependencies"
pnpm install

echo "==> Building shared packages"
pnpm --filter @gitchat/shared build
pnpm --filter @gitchat/config build

if [ ! -f .env ]; then
  echo "==> Creating .env from .env.example"
  cp .env.example .env
  echo "    Edit .env with your Supabase / Layerbase credentials"
fi

echo "==> Generating Prisma client"
pnpm db:generate || echo "Prisma generate skipped (set DATABASE_URL first)"

echo ""
echo "Setup complete."
echo "  Frontend:  pnpm --filter @gitchat/web dev"
echo "  Backend:   pnpm --filter @gitchat/server dev"
echo "  All:       pnpm dev"
echo "  Health:    curl http://localhost:3001/api/v1/health"
