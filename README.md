# GitChat

**Developer-centric communication platform** — discover and talk to other developers using their GitHub or GitLab identities.

Full-stack TypeScript modular monolith.

## Stack

| Layer            | Technology                                      |
|------------------|-------------------------------------------------|
| Frontend         | React, Vite, Tailwind, TanStack Query, Zustand, Socket.IO Client |
| Backend          | NestJS, Prisma, Zod, Socket.IO                  |
| Database         | Supabase PostgreSQL                             |
| Object Storage   | Supabase Storage                                |
| Redis            | Layerbase                                       |
| Auth             | GitHub + GitLab OAuth (Authorization Code)      |
| Video            | WebRTC signalling + STUN/TURN                   |
| Maps             | Leaflet / OpenStreetMap links                   |
| Deployment       | Vercel (frontend + HTTP); persistent WS gateway |
| Monorepo         | pnpm workspaces + Turborepo                     |

## Features implemented

- **Authentication** — GitHub & GitLab OAuth, secure HttpOnly sessions, account linking, logout, soft account deletion
- **Developer discovery** — exact + fuzzy search over usernames and display names (pg_trgm ready), ranked results, Redis cache
- **Conversations** — direct (deduplicated) and group chats, membership, roles, unread indicators
- **Messaging** — persistent messages (Postgres source of truth), cursor pagination, edit/delete, reactions, delivery/read receipts, idempotency keys
- **Real-time** — Socket.IO gateway with versioned event protocol, typing indicators, presence, multi-device rooms
- **Media** — signed upload/download URLs via Supabase Storage, MIME + size validation
- **Location** — share current location as a message (validated coordinates)
- **Calls** — initiate / accept / reject / end, ICE server config, call history, WebRTC signalling channel
- **Notifications** — in-app notification storage and read state
- **Moderation** — block / unblock / report users
- **Settings** — theme, notification preferences, discovery visibility
- **Security** — session guard, OAuth state validation, encrypted provider tokens, Helmet, CORS, global exception filter

## Quick start

```bash
# Prerequisites: Node ≥ 20, pnpm ≥ 9
corepack enable && corepack prepare pnpm@9.15.0 --activate

cp .env.example .env
# Fill DATABASE_URL, DIRECT_URL, SESSION_SECRET, OAuth clients, optional REDIS_URL / SUPABASE_*

pnpm install
pnpm --filter @gitchat/shared build
pnpm --filter @gitchat/config build
pnpm db:generate
pnpm db:migrate

pnpm dev
```

- Frontend: http://localhost:5173  
- API: http://localhost:3001  
- Health: http://localhost:3001/api/v1/health  
- Realtime: `ws://localhost:3001/realtime`

## Repository layout

```
gitchat/
├── apps/
│   ├── web/                 # React frontend
│   └── server/              # NestJS API + Socket.IO gateway
├── packages/
│   ├── shared/              # Types, Zod schemas, events, constants
│   └── config/              # Env validation
├── docs/                    # Architecture, security, deployment, …
├── infrastructure/          # docker-compose, setup scripts
└── .github/workflows/ci.yml
```

## Important notes

1. **PostgreSQL is the source of truth** for messages. Redis is ephemeral only.
2. **Persist before broadcast** — messages are written, then emitted.
3. **Vercel constraint** — the Socket.IO gateway needs a persistent runtime (or a managed realtime provider). Keep the HTTP API Vercel-compatible; isolate the gateway.
4. **No E2EE** is claimed or implemented.
5. External (non-registered) GitHub/GitLab profiles can appear in discovery later; they cannot receive messages until they register.

## Documentation

- [Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Reference](docs/api-reference.md)
- [WebSocket Protocol](docs/websocket-protocol.md)
- [Security](docs/security.md)
- [Deployment](docs/deployment.md)
- [Development Roadmap](docs/development-roadmap.md)

## License

Proprietary — All rights reserved.
