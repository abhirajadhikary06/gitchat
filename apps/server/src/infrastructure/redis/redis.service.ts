import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Redis client for Layerbase (managed Redis).
 *
 * Responsibilities in GitChat:
 * - Presence / online-offline state
 * - Typing indicators
 * - Caching
 * - Rate-limiting support
 * - Real-time event distribution (Pub/Sub where supported)
 * - Socket connection coordination
 *
 * Before relying on advanced commands, verify Layerbase support for:
 * - TLS requirements
 * - Blocking commands (if using BullMQ)
 * - Connection limits
 * - Persistence characteristics
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private connected = false;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const redisUrl = this.config.get<string>('REDIS_URL');

    if (!redisUrl) {
      this.logger.warn('REDIS_URL not set — Redis features will be unavailable');
      return;
    }

    try {
      const isTls = redisUrl.startsWith('rediss://');
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: true,
        tls: isTls ? { servername: new URL(redisUrl).hostname } : undefined,
      });

      this.client.on('error', (err) => {
        this.logger.error(`Redis error: ${err.message}`);
        this.connected = false;
      });

      this.client.on('connect', () => {
        this.logger.log('Connecting to Redis (Layerbase)...');
      });

      this.client.on('ready', () => {
        this.connected = true;
        this.logger.log('Connected to Redis (Layerbase)');
      });

      await this.client.connect();
    } catch (error) {
      this.logger.warn(
        `Redis connection failed — running without Redis. Error: ${(error as Error).message}`,
      );
      this.client = null;
      this.connected = false;
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
      this.logger.log('Disconnected from Redis');
    }
  }

  get isConnected(): boolean {
    return this.connected && this.client !== null;
  }

  getClient(): Redis | null {
    return this.client;
  }

  /**
   * Health probe for Redis.
   */
  async isHealthy(): Promise<{ status: 'up' | 'down' | 'unknown'; latencyMs?: number; message?: string }> {
    if (!this.client) {
      return { status: 'unknown', message: 'REDIS_URL not configured' };
    }

    const start = Date.now();
    try {
      const pong = await this.client.ping();
      if (pong === 'PONG') {
        return { status: 'up', latencyMs: Date.now() - start };
      }
      return { status: 'down', latencyMs: Date.now() - start, message: 'Unexpected PING response' };
    } catch (error) {
      return {
        status: 'down',
        latencyMs: Date.now() - start,
        message: (error as Error).message,
      };
    }
  }

  // Convenience helpers used by presence / typing modules later
  async setWithTtl(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!this.client) return;
    await this.client.set(key, value, 'EX', ttlSeconds);
  }

  async get(key: string): Promise<string | null> {
    if (!this.client) return null;
    return this.client.get(key);
  }

  async del(key: string): Promise<void> {
    if (!this.client) return;
    await this.client.del(key);
  }
}
