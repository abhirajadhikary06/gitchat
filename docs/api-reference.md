# API Reference

Base URL: `/api/v1`

All successful responses are JSON. Errors follow a consistent shape:

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

## Health

### `GET /health`

Full readiness probe (database, Redis, storage).

**Response 200**

```json
{
  "status": "ok",
  "timestamp": "2026-12-20T06:00:00.000Z",
  "version": "0.1.0",
  "services": {
    "database": { "status": "up", "latencyMs": 12 },
    "redis": { "status": "up", "latencyMs": 3 },
    "storage": { "status": "up", "message": "Bucket: gitchat-media" }
  }
}
```

### `GET /health/live`

Liveness probe — process is running. Does not touch external services.

```json
{ "status": "ok", "timestamp": "2026-12-20T06:00:00.000Z" }
```

## Authentication (Phase 2)

- `GET /auth/github` — start GitHub OAuth
- `GET /auth/github/callback`
- `GET /auth/gitlab` — start GitLab OAuth
- `GET /auth/gitlab/callback`
- `POST /auth/logout`
- `GET /auth/me`

## Users & Discovery (Phase 3)

- `GET /users/search?q=`

## Conversations & Messages (Phases 4–5)

Documented as those phases land.
