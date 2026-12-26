import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import type { HealthResponse } from '@gitchat/shared';
import { HealthService } from './health.service';

function toPublicService(service: HealthResponse['services'][string]) {
  const publicService: HealthResponse['services'][string] = { status: service.status };
  if (service.latencyMs !== undefined) publicService.latencyMs = service.latencyMs;
  return publicService;
}

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Full readiness check — probes database, Redis, and storage.
   * GET /api/v1/health
   */
  @Get()
  async check(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const result = await this.healthService.check();
    response.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      status: result.status,
      timestamp: result.timestamp,
      version: result.version,
      // Probe errors can contain credentials, hostnames, or database details.
      // Only expose status and latency in the public readiness response.
      services: Object.fromEntries(
        Object.entries(result.services).map(([name, service]) => [name, toPublicService(service)]),
      ),
    };
  }

  /**
   * Liveness probe — process is alive.
   * GET /api/v1/health/live
   */
  @Get('live')
  live() {
    return this.healthService.live();
  }
}
