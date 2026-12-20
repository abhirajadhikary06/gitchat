/** Core shared domain types */

export type UUID = string;

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ApiError {
  statusCode: number;
  message: string;
  error?: string;
  details?: unknown;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: Record<string, unknown>;
}

export type PresenceStatus = 'online' | 'offline' | 'away';

export interface UserPresence {
  userId: UUID;
  status: PresenceStatus;
  lastSeenAt: string;
}
