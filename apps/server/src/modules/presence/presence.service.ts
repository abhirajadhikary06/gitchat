import { Injectable } from '@nestjs/common';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { REDIS_KEYS, PRESENCE_TTL_SECONDS, TYPING_TTL_SECONDS } from '@gitchat/shared';
import type { PresenceStatus } from '@gitchat/shared';

@Injectable()
export class PresenceService {
  constructor(private readonly redis: RedisService) {}

  async setOnline(userId: string) {
    await this.redis.setWithTtl(
      `${REDIS_KEYS.PRESENCE}${userId}`,
      JSON.stringify({ status: 'online', lastSeenAt: new Date().toISOString() }),
      PRESENCE_TTL_SECONDS,
    );
  }

  async setOffline(userId: string) {
    await this.redis.setWithTtl(
      `${REDIS_KEYS.PRESENCE}${userId}`,
      JSON.stringify({ status: 'offline', lastSeenAt: new Date().toISOString() }),
      PRESENCE_TTL_SECONDS * 10,
    );
  }

  async heartbeat(userId: string) {
    await this.setOnline(userId);
  }

  async getStatus(userId: string): Promise<{ status: PresenceStatus; lastSeenAt: string }> {
    const raw = await this.redis.get(`${REDIS_KEYS.PRESENCE}${userId}`);
    if (!raw) {
      return { status: 'offline', lastSeenAt: new Date(0).toISOString() };
    }
    return JSON.parse(raw);
  }

  async getMany(userIds: string[]) {
    const results: Record<string, { status: PresenceStatus; lastSeenAt: string }> = {};
    for (const id of userIds) {
      results[id] = await this.getStatus(id);
    }
    return results;
  }

  async setTyping(conversationId: string, userId: string) {
    await this.redis.setWithTtl(
      `${REDIS_KEYS.TYPING}${conversationId}:${userId}`,
      '1',
      TYPING_TTL_SECONDS,
    );
  }

  async clearTyping(conversationId: string, userId: string) {
    await this.redis.del(`${REDIS_KEYS.TYPING}${conversationId}:${userId}`);
  }
}
