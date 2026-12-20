# Deployment

## Components

| Component              | Platform                          |
|------------------------|-----------------------------------|
| Frontend               | Vercel                            |
| HTTP API               | Vercel-compatible NestJS          |
| Persistent WebSocket   | Managed provider or dedicated runtime (not short-lived Vercel Functions) |
| PostgreSQL             | Supabase                          |
| Object Storage         | Supabase Storage                  |
| Redis                  | Layerbase                         |

## Environment

Configure the variables listed in `.env.example` in Vercel project settings (Production + Preview).

Critical production settings:

- `NODE_ENV=production`
- Strong `SESSION_SECRET` (≥ 32 chars)
- `TOKEN_ENCRYPTION_KEY`
- Correct OAuth callback URLs for the production domain
- `DATABASE_URL` (pooled) + `DIRECT_URL` (migrations)

## Frontend

```bash
cd apps/web
pnpm build
# Deploy dist/ to Vercel (or use Vercel Git integration)
```

## Backend

NestJS can be adapted to Vercel serverless handlers for pure HTTP routes. Long-lived Socket.IO must use a separate gateway or a managed real-time service. Keep the real-time interface abstract so the provider can change.

## Migrations

Run `pnpm db:migrate:deploy` as part of the CI/CD pipeline against the production database (using `DIRECT_URL`).

## Health Checks

- Liveness: `GET /api/v1/health/live`
- Readiness: `GET /api/v1/health`

## Notes

- Local Docker networking ≠ Vercel production networking
- Do not assume permanent WebSocket connections inside ordinary Vercel Functions
