import { z } from 'zod';

/** Common validation schemas shared between frontend and backend */

export const uuidSchema = z.string().uuid();

export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const searchQuerySchema = z.object({
  q: z.string().min(1).max(100).trim(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  timestamp: z.string().datetime(),
  version: z.string(),
  services: z.record(
    z.object({
      status: z.enum(['up', 'down', 'unknown']),
      latencyMs: z.number().optional(),
      message: z.string().optional(),
    }),
  ),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type Pagination = z.infer<typeof paginationSchema>;
