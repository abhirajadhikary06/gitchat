import { loadServerEnv, type ServerEnv } from '@gitchat/config';

/**
 * NestJS ConfigModule validate function.
 * Throws on invalid configuration so the process fails fast.
 */
export function validateEnv(config: Record<string, unknown>): ServerEnv {
  // For local development without a real DATABASE_URL we allow a placeholder
  // so the app can still boot for health checks and unit tests.
  const env = {
    ...config,
    DATABASE_URL:
      (config.DATABASE_URL as string) ||
      'postgresql://postgres:postgres@localhost:5432/gitchat?schema=public',
    SESSION_SECRET:
      (config.SESSION_SECRET as string) ||
      'dev-only-session-secret-change-in-production-32chars',
  };

  return loadServerEnv(env as NodeJS.ProcessEnv);
}
