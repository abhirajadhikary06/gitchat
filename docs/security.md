# Security

## Authentication

- OAuth 2.0 Authorization Code flow (GitHub + GitLab)
- PKCE where supported
- Server-side token exchange only
- Session stored server-side; client receives an HttpOnly, Secure, SameSite cookie
- Session revocation and expiration supported
- Provider tokens encrypted at rest (`TOKEN_ENCRYPTION_KEY`)

## Authorization

- Never trust client-supplied user IDs or conversation IDs for authorization
- Every message, reaction, and membership action is checked against the authenticated session and membership tables
- File access requires server-side authorization before signed URL issuance

## Input & Output

- Zod validation on all external inputs
- Helmet security headers
- CORS restricted to the configured `WEB_URL`
- Rate limiting (Redis-backed where available)

## Storage

- Private Supabase Storage buckets
- Randomized object keys
- MIME-type and file-signature validation
- Size limits enforced
- Service-role key never exposed to the frontend

## Secrets

- All secrets live in environment variables
- Separate credentials for development and production
- Never committed to the repository

## Claims

End-to-end encryption is **not** implemented. Do not claim E2EE.
