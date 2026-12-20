# Database Design

## Engine

- **Supabase-managed PostgreSQL**
- Prisma ORM + Prisma Migrate
- Connection pooling via Supabase pooler (`DATABASE_URL`)
- Direct connection for migrations (`DIRECT_URL`)

## Core Entities

| Model                 | Purpose                                      |
|-----------------------|----------------------------------------------|
| User                  | GitChat account                              |
| UserIdentity          | Linked GitHub / GitLab identity              |
| Session               | Server-side session records                  |
| Conversation          | Direct or group chat                         |
| ConversationMember    | Membership + role + last-read                |
| Message               | Persistent message (source of truth)         |
| Attachment            | File metadata (binaries in Supabase Storage) |
| MessageReaction       | Emoji reactions                              |
| MessageReceipt        | Delivered / read receipts                    |
| CallSession           | Call history                                 |
| CallParticipant       | Participants in a call                       |
| Notification          | In-app notifications                         |
| UserBlock / UserReport| Moderation                                   |
| UserSettings          | Preferences                                  |
| ConversationSettings  | Per-conversation mute / archive / pin        |
| StickerPack           | Sticker metadata                             |

## Design Rules

- UUID primary keys everywhere
- Soft deletes where justified (`deletedAt`)
- Explicit foreign keys and cascade behaviour
- Unique constraints to prevent duplicate direct conversations and duplicate reactions
- Cursor-based pagination on message history (`conversationId + createdAt`)
- Indexes on search fields (`displayName`, `username`) and foreign keys
- `pg_trgm` + GIN indexes planned for fuzzy discovery (Phase 3)

## Migrations

```bash
pnpm db:migrate          # development
pnpm db:migrate:deploy   # production
```

Never use `prisma db push` against production.

## Auth Note

GitChat owns its own session model. Supabase Auth is **not** used as the primary session authority. GitHub and GitLab remain the login providers.
