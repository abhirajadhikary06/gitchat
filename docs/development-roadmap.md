# Development Roadmap

## Phase 1 — Foundation ✅

- [x] pnpm monorepo + Turborepo
- [x] TypeScript strict mode
- [x] React + Vite + Tailwind frontend shell
- [x] NestJS backend skeleton
- [x] Shared packages (`@gitchat/shared`, `@gitchat/config`)
- [x] Prisma schema for core entities
- [x] Supabase PostgreSQL client (Prisma)
- [x] Layerbase Redis client
- [x] Supabase Storage client
- [x] Environment validation
- [x] Health-check endpoints
- [x] Unit tests for health service
- [x] Initial documentation
- [x] CI workflow skeleton

## Phase 2 — Authentication

- GitHub OAuth
- GitLab OAuth
- User identities + sessions
- Account linking
- Logout / session revocation

## Phase 3 — Developer Discovery

- Profiles
- Exact + fuzzy search (`pg_trgm`)
- External profile previews

## Phase 4 — Conversations

- Direct & group conversations
- Membership & roles
- Conversation listing

## Phase 5 — Messaging

- Real-time transport abstraction
- Text messages, history, pagination
- Delivery & read receipts
- Typing indicators & presence

## Phase 6 — Rich Messaging

- Images, videos, documents
- Emojis, stickers, GIFs
- Reactions

## Phase 7 — Location

- Geolocation + Leaflet maps
- Location messages & live sharing

## Phase 8 — Video Calls

- WebRTC one-to-one
- Signalling via real-time layer
- STUN/TURN
- Call history

## Phase 9 — Production

- Security audit
- Load testing (k6)
- Monitoring & backups
- CI/CD polish
- Vercel deployment
- Operational runbooks
