# Architecture

## Overview

GitChat is a **modular monolith**. All business logic lives in a single NestJS process with clear module boundaries. Modules are designed so they can be extracted into independent services later without rewriting domain logic.

```
┌─────────────────────────────────────────────────────────────┐
│                        Clients                              │
│              React (Vite) · WebRTC · Leaflet                │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTPS / WSS
┌───────────────────────────▼─────────────────────────────────┐
│                     Edge / Vercel                           │
│              Frontend static + HTTP API                     │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                   NestJS Application                        │
│  ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌─────────────────┐  │
│  │  Auth   │ │  Users  │ │ Messages │ │  Conversations  │  │
│  └─────────┘ └─────────┘ └──────────┘ └─────────────────┘  │
│  ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌─────────────────┐  │
│  │ Presence│ │  Media  │ │  Calls   │ │ Notifications   │  │
│  └─────────┘ └─────────┘ └──────────┘ └─────────────────┘  │
│                                                             │
│  Infrastructure: Prisma · Redis · Storage · Logging         │
│  Real-time: Gateway abstraction (Socket.IO / managed)       │
└───────┬─────────────────┬──────────────────┬────────────────┘
        │                 │                  │
   ┌────▼────┐      ┌─────▼─────┐     ┌──────▼──────┐
   │Supabase │      │ Layerbase │     │  Supabase   │
   │Postgres │      │   Redis   │     │   Storage   │
   └─────────┘      └───────────┘     └─────────────┘
```

## Principles

1. **PostgreSQL is the source of truth** for all durable data (users, messages, conversations, receipts).
2. **Redis** holds ephemeral state only (presence, typing, short-lived caches, rate limits).
3. **Persist before broadcast** — messages are written to PostgreSQL, then emitted over the real-time channel.
4. **Idempotency** — clients supply idempotency keys for message creation.
5. **Authorization at every boundary** — never trust client-supplied sender IDs or conversation membership.
6. **Real-time transport is abstracted** so Socket.IO can be replaced by a managed provider without changing messaging logic.
7. **Vercel constraint** — long-lived WebSocket servers are not hosted inside ordinary Vercel Functions. Persistent gateways (if needed) run on a compatible runtime and stay behind the application interface.

## Module Boundaries

Each NestJS module owns its domain:

| Module          | Responsibility                                      |
|-----------------|-----------------------------------------------------|
| auth            | OAuth, sessions, account linking                    |
| users           | Profiles, settings                                  |
| discovery       | Search, fuzzy matching, external profile previews   |
| conversations   | Direct & group chats, membership                    |
| messages        | Persistence, receipts, reactions                    |
| media           | Upload authorization, signed URLs, validation       |
| presence        | Online/offline via Redis                            |
| calls           | WebRTC signalling orchestration                     |
| locations       | Location message validation                         |
| notifications   | In-app + push preference delivery                   |
| moderation      | Blocks, reports                                     |

## Real-time Protocol

Events are versioned (`v: "1"`). See [websocket-protocol.md](./websocket-protocol.md).

## Scaling Path

1. Vertical scaling of the monolith.
2. Extract the real-time gateway.
3. Extract read-heavy modules (discovery, presence) if needed.
4. Only then consider message write path extraction.
