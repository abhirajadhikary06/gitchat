/** Application-wide constants */

export const APP_NAME = 'GitChat';
export const APP_VERSION = '0.1.0';

/** API version prefix */
export const API_PREFIX = '/api/v1';

/** Cookie names */
export const SESSION_COOKIE_NAME = 'gitchat_session';

/** Pagination defaults */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** File upload limits (bytes) */
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB
export const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25 MB
export const MAX_DOCUMENT_SIZE = 25 * 1024 * 1024; // 25 MB
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

/** Allowed MIME types */
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
] as const;

export const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export const ALLOWED_AUDIO_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
] as const;

export const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

/** Redis key prefixes */
export const REDIS_KEYS = {
  PRESENCE: 'presence:',
  TYPING: 'typing:',
  RATE_LIMIT: 'rl:',
  CACHE: 'cache:',
  SESSION: 'session:',
} as const;

/** Presence TTL in seconds */
export const PRESENCE_TTL_SECONDS = 60;

/** Typing indicator TTL in seconds */
export const TYPING_TTL_SECONDS = 5;

/** OAuth providers */
export const OAUTH_PROVIDERS = ['github', 'gitlab'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];
