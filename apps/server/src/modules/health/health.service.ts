import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { APP_VERSION } from '@gitchat/shared';
import type { HealthResponse } from '@gitchat/shared';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  async check(): Promise<HealthResponse> {
    const [db, redis, storage] = await Promise.all([
      this.prisma.isHealthy(),
      this.redis.isHealthy(),
      this.storage.isHealthy(),
    ]);

    const services = {
      database: db,
      redis,
      storage,
    };

    const allUp = Object.values(services).every((s) => s.status === 'up');
    const anyDown = Object.values(services).some((s) => s.status === 'down');

    let status: HealthResponse['status'] = 'ok';
    if (anyDown) status = 'degraded';
    if (!allUp && anyDown && db.status === 'down') status = 'error';

    return {
      status,
      timestamp: new Date().toISOString(),
      version: APP_VERSION,
      services,
    };
  }

  /**
   * Lightweight liveness probe — does not touch external services.
   */
  live(): { status: 'ok'; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
