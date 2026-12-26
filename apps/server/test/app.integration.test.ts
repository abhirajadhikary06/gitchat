import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { HealthController } from '../src/modules/health/health.controller';
import { HealthService } from '../src/modules/health/health.service';

const check = vi.fn();

function okHealth() {
  return {
    status: 'ok' as const,
    timestamp: '2026-01-01T00:00:00.000Z',
    version: '0.1.0',
    services: {
      database: { status: 'up' as const },
      redis: { status: 'up' as const },
      storage: { status: 'up' as const },
    },
  };
}

describe('Health API (Integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    Reflect.defineMetadata('design:paramtypes', [HealthService], HealthController);
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            live: () => ({ status: 'ok' }),
            check,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    check.mockReset();
    check.mockResolvedValue(okHealth());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health/live returns 200 ok', async () => {
    const res = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /health returns 200 with service statuses', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.services.database.status).toBe('up');
  });

  it.each(['degraded', 'error'] as const)(
    'GET /health returns 503 and hides probe details for %s readiness',
    async (status) => {
      check.mockResolvedValue({
        ...okHealth(),
        status,
        internalDetails: 'secret',
        services: {
          database: {
            status: status === 'error' ? 'down' : 'up',
            latencyMs: 5,
            message: 'connection refused; password=secret',
          },
          redis: { status: 'up' },
          storage: { status: 'up', message: 'Bucket: private-bucket' },
        },
      });

      const res = await request(app.getHttpServer()).get('/health').expect(503);

      expect(res.body.status).toBe(status);
      expect(res.body.services.database.message).toBeUndefined();
      expect(res.body.services.storage.message).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('secret');
      expect(JSON.stringify(res.body)).not.toContain('private-bucket');
    },
  );
});
