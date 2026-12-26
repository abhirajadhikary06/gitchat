import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HealthService } from './health.service';

describe('HealthService', () => {
  const mockPrisma = {
    isHealthy: vi.fn(),
  };
  const mockRedis = {
    isHealthy: vi.fn(),
  };
  const mockStorage = {
    isHealthy: vi.fn(),
  };

  let service: HealthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new HealthService(mockPrisma as any, mockRedis as any, mockStorage as any);
  });

  it('returns ok when all services are up', async () => {
    mockPrisma.isHealthy.mockResolvedValue({ status: 'up', latencyMs: 5 });
    mockRedis.isHealthy.mockResolvedValue({ status: 'up', latencyMs: 2 });
    mockStorage.isHealthy.mockResolvedValue({ status: 'up' });

    const result = await service.check();

    expect(result.status).toBe('ok');
    expect(result.version).toBeDefined();
    expect(result.services.database.status).toBe('up');
    expect(result.services.redis.status).toBe('up');
    expect(result.services.storage.status).toBe('up');
  });

  it('returns degraded when a non-critical service is down', async () => {
    mockPrisma.isHealthy.mockResolvedValue({ status: 'up', latencyMs: 5 });
    mockRedis.isHealthy.mockResolvedValue({ status: 'down', message: 'timeout' });
    mockStorage.isHealthy.mockResolvedValue({ status: 'up' });

    const result = await service.check();

    expect(result.status).toBe('degraded');
  });

  it('returns error when database is down', async () => {
    mockPrisma.isHealthy.mockResolvedValue({ status: 'down', message: 'connection refused' });
    mockRedis.isHealthy.mockResolvedValue({ status: 'up' });
    mockStorage.isHealthy.mockResolvedValue({ status: 'up' });

    const result = await service.check();

    expect(result.status).toBe('error');
  });

  it('returns degraded when a service is unknown', async () => {
    mockPrisma.isHealthy.mockResolvedValue({ status: 'up', latencyMs: 5 });
    mockRedis.isHealthy.mockResolvedValue({
      status: 'unknown',
      message: 'REDIS_URL not configured',
    });
    mockStorage.isHealthy.mockResolvedValue({ status: 'up' });

    const result = await service.check();

    expect(result.status).toBe('degraded');
  });

  it('live probe always returns ok', () => {
    const result = service.live();
    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });
});
