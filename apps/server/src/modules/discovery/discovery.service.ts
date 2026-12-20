import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Search registered GitChat users first (exact → prefix → fuzzy via pg_trgm).
   * External GitHub/GitLab profiles are NOT queried on every keystroke.
   */
  async search(query: string, opts: { cursor?: string; limit?: number; excludeUserId?: string }) {
    const limit = Math.min(opts.limit ?? 20, 50);
    const q = query.trim();
    if (!q) return { items: [], nextCursor: null, hasMore: false };

    // Cache key (scoped per caller so excludeUserId doesn't poison other users' results)
    const cacheKey = `cache:search:${opts.excludeUserId || ''}:${q.toLowerCase()}:${opts.cursor || ''}:${limit}`;
    if (this.redis.isConnected) {
      const cached = await this.redis.get(cacheKey);
      if (cached) return JSON.parse(cached);
    }

    // Exact identity username matches first
    const exactIdentities = await this.prisma.userIdentity.findMany({
      where: {
        username: { equals: q, mode: 'insensitive' },
        user: { deletedAt: null, ...(opts.excludeUserId ? { id: { not: opts.excludeUserId } } : {}) },
      },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            identities: { select: { provider: true, username: true, profileUrl: true } },
          },
        },
      },
      take: limit,
    });

    const exactUserIds = new Set(exactIdentities.map((i: any) => i.userId));

    // Prefix / contains on display name and username
    const fuzzyUsers = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        id: {
          notIn: [
            ...exactUserIds,
            ...(opts.excludeUserId ? [opts.excludeUserId] : []),
          ],
        },
        OR: [
          { displayName: { contains: q, mode: 'insensitive' } },
          {
            identities: {
              some: { username: { contains: q, mode: 'insensitive' } },
            },
          },
        ],
      },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        identities: { select: { provider: true, username: true, profileUrl: true } },
      },
      take: limit,
      orderBy: { displayName: 'asc' },
    });

    // Rank: exact first, then fuzzy
    const items = [
      ...exactIdentities.map((i: any) => ({
        ...i.user,
        matchType: 'exact' as const,
        matchedUsername: i.username,
        registered: true,
      })),
      ...fuzzyUsers.map((u: any) => ({
        ...u,
        matchType: 'fuzzy' as const,
        matchedUsername: u.identities[0]?.username ?? null,
        registered: true,
      })),
    ].slice(0, limit);

    const result = {
      items,
      nextCursor: items.length === limit ? items[items.length - 1]?.id ?? null : null,
      hasMore: items.length === limit,
    };

    if (this.redis.isConnected && items.length > 0) {
      await this.redis.setWithTtl(cacheKey, JSON.stringify(result), 30);
    }

    return result;
  }
}
