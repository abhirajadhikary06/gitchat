import { z } from 'zod';

/**
 * Environment variable schema for the GitChat server.
 * Validated at startup — the process fails fast on missing/invalid config.
 */
export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  WEB_URL: z.string().url().default('http://localhost:5173'),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().min(1).optional(),

  // Redis (optional — falls back to in-memory)
  REDIS_URL: z.string().min(1).optional(),

  // Neon S3 Object Storage (optional — for media uploads)
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_BUCKET: z.string().default('gitchat-media'),

  // OAuth (GitHub / GitLab)
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_CALLBACK_URL: z.string().url().optional(),
  GITLAB_CLIENT_ID: z.string().optional(),
  GITLAB_CLIENT_SECRET: z.string().optional(),
  GITLAB_CALLBACK_URL: z.string().url().optional(),

  // Security
  TOKEN_ENCRYPTION_KEY: z.string().min(16).optional(),

  // WebRTC (optional — defaults to Google public STUN)
  STUN_SERVER_URL: z.string().optional(),
  TURN_SERVER_URL: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_PASSWORD: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validate and parse process.env for the server.
 * Throws a descriptive ZodError on failure.
 */
export function loadServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  const result = serverEnvSchema.safeParse(env);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  return result.data;
}

/**
 * Public frontend environment (Vite).
 * Only non-secret values are allowed here.
 */
export const publicEnvSchema = z.object({
  VITE_API_URL: z.string().url().default('http://localhost:3001'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
